from fastapi import APIRouter, Request

from energy_brain.api.deps import ExplainerDep, ServiceDep, api_error, client_key, whatif_rate_error
from energy_brain.api.models import ErrorBody, ExplainRequest, ExplainResponse
from energy_brain.api.service import InvalidOverrides, RateLimited, ServiceBusy

router = APIRouter(tags=["explain"])


@router.post(
    "/explain",
    response_model=ExplainResponse,
    summary="Ask the Explainer about a plan",
    responses={
        422: {
            "description": "invalid operator override or request validation error",
            "content": {
                "application/json": {
                    "schema": {
                        "anyOf": [
                            {"$ref": "#/components/schemas/ErrorBody"},
                            {"$ref": "#/components/schemas/HTTPValidationError"},
                        ]
                    }
                }
            },
        },
        429: {"model": ErrorBody, "description": "too many questions or uncached override computations"},
        503: {"model": ErrorBody, "description": "all LLM slots busy, or no forecast could be made"},
    },
)
def explain(
    req: ExplainRequest,
    request: Request,
    service: ServiceDep,
    agent: ExplainerDep,
) -> ExplainResponse:
    """Answers with numbers traced to tool outputs only (`verified`, `provenance`), or a refusal. LLM problems
    (no key, rate limit, network...) come back as 200 with `error` set and a clear `answer`. A stored verified
    demo answer may be served for a normal plan (`cached: true`, see docs/api.md)."""
    client = client_key(request)
    try:
        service.limiter.hit(client)
    except RateLimited as exc:
        who = "from this client" if exc.scope == "client" else "in total"
        raise api_error(
            429,
            "rate_limited",
            f"Too many questions {who}; please wait {exc.retry_after_s:.0f} s and try again.",
            retry_after_s=round(exc.retry_after_s, 1),
        ) from None
    try:
        return service.explain(req, agent, client)
    except InvalidOverrides as exc:
        raise api_error(422, "invalid_overrides", str(exc)) from None
    except RateLimited as exc:
        raise whatif_rate_error(exc) from None
    except ServiceBusy:
        raise api_error(503, "busy", "The Explainer is busy; please try again shortly.", 5.0) from None
