import { FALLBACK_ALT } from './webgl'

/** Static picture of the campus for devices without WebGL; the list and legend beside it carry the data. */
export default function CampusFallback() {
  return <figure className="campus-fallback">
    <img src="/campus-fallback.webp" width={1280} height={800} loading="lazy" decoding="async"
      alt={FALLBACK_ALT} />
    <figcaption>The interactive 3D view needs WebGL, which this browser does not offer. The building list shows
      every building's power status.</figcaption>
  </figure>
}
