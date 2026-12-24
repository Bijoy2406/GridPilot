# The browser build contains only public configuration; use relative API requests.
FROM node:22-slim AS web
WORKDIR /web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONPATH=/app/src \
    HOME=/home/user \
    EB_STATIC_DIR=/app/web-dist \
    EB_WARMUP=1 \
    EB_EXPLAIN_CACHE=prefer \
    LLM_PROVIDER=groq \
    LLM_MODEL=openai/gpt-oss-120b

# LightGBM's wheel needs OpenMP; no compiler or development dependencies are installed.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 1000 user \
    && mkdir /app && chown user:user /app
WORKDIR /app
COPY --chown=user:user pyproject.toml README.md ./
COPY --chown=user:user src/ ./src/
# The mcp extra is for the compose service `mcp` (same image, another command).
RUN pip install --no-cache-dir ".[mcp]" && rm -rf build src/*.egg-info

# PYTHONPATH deliberately uses /app/src: existing modules resolve config/data/models
# relative to their source tree. A site-packages import would look in the wrong root.
COPY --chown=user:user config/ ./config/
COPY --chown=user:user prompts/ ./prompts/
COPY --chown=user:user reports/backtest.json reports/explainer_demo_answers.json reports/forecast_metrics.json ./reports/
COPY --chown=user:user deploy/artifacts/ ./deploy/artifacts/
COPY --from=web --chown=user:user /web/dist/ ./web-dist/
USER user

# The placeholder keeps COPY valid in the main repo and --regenerate exports.
# Only the fallback needs weather network access; a bad manifest always fails the build.
RUN set -eu; \
    if [ -f deploy/artifacts/MANIFEST.sha256 ]; then \
        (cd deploy/artifacts && sha256sum -c MANIFEST.sha256); \
        mkdir -p data/processed models; \
        mv deploy/artifacts/data/processed/*.parquet data/processed/; \
        mv deploy/artifacts/models/*.txt models/; \
        rm -rf deploy/artifacts; \
        printf '\nUsing shipped data and models (verified)\n'; \
    else \
        printf '\nRegenerating data and models\n'; \
        rm -rf deploy/artifacts; \
        printf '\n[1/5] Downloading and cleaning 2022-2024 weather\n' \
        && python -m energy_brain.data.download_weather \
        && printf '\n[2/5] Simulating PV\n' \
        && python -m energy_brain.data.simulate_pv \
        && printf '\n[3/5] Generating synthetic load\n' \
        && python -m energy_brain.data.synthetic_load \
        && printf '\n[4/5] Training solar quantile forecasters\n' \
        && python -m energy_brain.forecast.solar --train \
        && printf '\n[5/5] Training load quantile forecasters\n' \
        && python -m energy_brain.forecast.load --train \
        && rm -rf data/raw; \
    fi

EXPOSE 7860
# Exec form, so uvicorn receives SIGTERM directly. `serve` reads PORT (default 7860) and refuses to start
# unless EB_TRUSTED_PROXY is set: deploy/vps/docker-compose.yml uses `gateway`; a Hugging Face Space sets `*`
# as a Space variable (docs/deploy.md). There is deliberately no default here.
CMD ["python", "-m", "energy_brain.api", "serve"]
