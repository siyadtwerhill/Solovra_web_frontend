import { Link, useNavigate } from "react-router-dom";
import brandMark from "../assets/solvera-mark.png";

/**
 * Solvera Retail error pages: 404 and 403.
 *
 *   import { NotFoundPage, ForbiddenPage } from "./components/ErrorPage";
 *
 *   <Route path="*" element={<NotFoundPage />} />
 *   <Route path="forbidden" element={<ForbiddenPage homeTo="/v1" />} />
 *
 * Props (both pages):
 *   homeTo       string  where "Back to home" goes. Default "/".
 *   supportHref  string  optional: shows a "Contact support" link when set.
 *
 * Colors come from the app theme tokens in index.css, so the pages follow
 * light and dark mode. Needs src/assets/solvera-mark.png.
 */

function ErrorPage({
  code,
  accent,
  accentSoft,
  onAccent,
  heading,
  body,
  homeTo = "/",
  supportHref,
}) {
  const navigate = useNavigate();

  return (
    <div
      className="sp-err"
      style={{
        "--sp-accent": accent,
        "--sp-accent-soft": accentSoft,
        "--sp-on-accent": onAccent,
      }}
    >
      <main className="sp-err__wrap">
        <span className="sp-err__eyebrow">
          <span className="sp-err__dot" />
          Error {code}
        </span>

        <div className="sp-err__code" role="img" aria-label={code}>
          <span className="sp-err__digit">{code[0]}</span>
          <span className="sp-err__mark" aria-hidden="true">
            <img src={brandMark} alt="" />
          </span>
          <span className="sp-err__digit">{code[2]}</span>
        </div>

        <h1 className="sp-err__title">{heading}</h1>
        <p className="sp-err__body">{body}</p>

        <div className="sp-err__actions">
          <Link to={homeTo} className="sp-err__btn sp-err__btn--primary">
            Back to home
          </Link>
          <button
            type="button"
            className="sp-err__btn sp-err__btn--ghost"
            onClick={() => navigate(-1)}
          >
            Go back
          </button>
        </div>

        {supportHref && (
          <p className="sp-err__foot">
            Still stuck? <a href={supportHref}>Contact support</a>
          </p>
        )}
      </main>

      <style>{`
        .sp-err {
          --sp-bg: rgb(var(--color-warmcream));
          --sp-text: rgb(var(--color-charcoal));
          --sp-muted: rgb(var(--color-charcoal) / 0.62);
          --sp-accent-text: color-mix(in srgb, var(--sp-accent) 70%, rgb(var(--color-charcoal)));
          position: relative;
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 32px;
          overflow: hidden;
          background: var(--sp-bg);
          color: var(--sp-text);
          font-family: inherit;
        }
        .sp-err::before {
          content: "";
          position: absolute;
          inset: 0;
          background: radial-gradient(
            60vw 60vw at 50% 42%,
            var(--sp-accent-soft),
            transparent 70%
          );
          pointer-events: none;
        }
        .sp-err::after {
          content: "";
          position: absolute;
          inset: 0;
          background-image:
            linear-gradient(rgb(var(--color-olive) / 0.06) 1px, transparent 1px),
            linear-gradient(90deg, rgb(var(--color-olive) / 0.06) 1px, transparent 1px);
          background-size: 46px 46px;
          -webkit-mask-image: radial-gradient(70vw 70vw at 50% 45%, #000 20%, transparent 75%);
          mask-image: radial-gradient(70vw 70vw at 50% 45%, #000 20%, transparent 75%);
          pointer-events: none;
        }

        .sp-err__wrap {
          position: relative;
          z-index: 1;
          text-align: center;
          max-width: 620px;
          animation: sp-err-enter 0.6s cubic-bezier(0.2, 0.7, 0.3, 1) both;
        }
        @keyframes sp-err-enter {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: none; }
        }

        .sp-err__eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 28px;
          padding: 6px 14px;
          font-size: 12px;
          font-weight: 600;
          letter-spacing: 0.16em;
          text-transform: uppercase;
          color: var(--sp-accent-text);
          border: 1px solid color-mix(in srgb, var(--sp-accent) 35%, transparent);
          background: color-mix(in srgb, var(--sp-accent) 10%, transparent);
          border-radius: 999px;
        }
        .sp-err__dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--sp-accent);
          animation: sp-err-blip 1.6s ease-in-out infinite;
        }
        @keyframes sp-err-blip {
          0%, 100% { opacity: 0.35; }
          50%      { opacity: 1; }
        }

        .sp-err__code {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-bottom: 30px;
        }
        .sp-err__digit {
          font-size: clamp(90px, 21vw, 170px);
          font-weight: 800;
          line-height: 0.85;
          letter-spacing: -0.04em;
          color: var(--sp-text);
        }

        /* The Solvera mark sits on a white tile so its navy stays visible in dark mode */
        .sp-err__mark {
          position: relative;
          display: grid;
          place-items: center;
          flex: none;
          width: clamp(104px, 24vw, 178px);
          height: clamp(104px, 24vw, 178px);
          margin: 0 4px;
          background: #fff;
          border-radius: 28%;
          box-shadow:
            0 18px 46px -14px color-mix(in srgb, var(--sp-accent) 60%, transparent),
            0 0 0 1px rgb(var(--color-charcoal) / 0.08);
          animation: sp-err-float 4.2s ease-in-out infinite;
        }
        .sp-err__mark img {
          width: 66%;
          height: 66%;
          object-fit: contain;
        }
        .sp-err__mark::after {
          content: "";
          position: absolute;
          inset: -8px;
          border-radius: 32%;
          border: 1.5px solid var(--sp-accent);
          opacity: 0;
          animation: sp-err-ring 2.6s ease-out infinite;
        }
        @keyframes sp-err-float {
          0%, 100% { transform: translateY(0); }
          50%      { transform: translateY(-7px); }
        }
        @keyframes sp-err-ring {
          0%   { opacity: 0.55; transform: scale(0.96); }
          100% { opacity: 0;    transform: scale(1.2); }
        }

        .sp-err__title {
          margin: 0 0 12px;
          font-size: clamp(21px, 4.4vw, 27px);
          font-weight: 700;
          letter-spacing: -0.01em;
        }
        .sp-err__body {
          margin: 0 auto 34px;
          max-width: 44ch;
          font-size: 15px;
          line-height: 1.65;
          color: var(--sp-muted);
        }

        .sp-err__actions {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 12px;
        }
        .sp-err__btn {
          display: inline-flex;
          align-items: center;
          padding: 12px 24px;
          font: inherit;
          font-size: 14px;
          font-weight: 700;
          text-decoration: none;
          border-radius: 999px;
          cursor: pointer;
          transition: transform 0.16s ease, box-shadow 0.16s ease,
            background 0.16s ease, border-color 0.16s ease;
        }
        .sp-err__btn:active { transform: translateY(1px); }
        .sp-err__btn:focus-visible {
          outline: 2px solid var(--sp-accent);
          outline-offset: 3px;
        }
        .sp-err__btn--primary {
          background: var(--sp-accent);
          color: var(--sp-on-accent);
          border: 1px solid transparent;
        }
        .sp-err__btn--primary:hover {
          box-shadow: 0 8px 28px color-mix(in srgb, var(--sp-accent) 45%, transparent);
        }
        .sp-err__btn--ghost {
          background: transparent;
          color: var(--sp-text);
          border: 1px solid rgb(var(--color-charcoal) / 0.18);
        }
        .sp-err__btn--ghost:hover {
          border-color: rgb(var(--color-charcoal) / 0.4);
          background: rgb(var(--color-charcoal) / 0.04);
        }

        .sp-err__foot {
          margin: 40px 0 0;
          font-size: 12.5px;
          color: rgb(var(--color-charcoal) / 0.5);
        }
        .sp-err__foot a {
          color: rgb(var(--color-charcoal) / 0.65);
          text-decoration: none;
          border-bottom: 1px dotted rgb(var(--color-charcoal) / 0.35);
        }
        .sp-err__foot a:hover {
          color: var(--sp-accent-text);
          border-color: var(--sp-accent);
        }

        @media (prefers-reduced-motion: reduce) {
          .sp-err__wrap, .sp-err__dot, .sp-err__mark, .sp-err__mark::after { animation: none; }
        }
      `}</style>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */
export function NotFoundPage(props) {
  return (
    <ErrorPage
      code="404"
      accent="rgb(var(--color-olive))"
      accentSoft="rgb(var(--color-olive) / 0.10)"
      onAccent="rgb(var(--color-ivory))"
      heading="This page went off the map"
      body="The link you followed is broken, or the page has been moved or removed. Let's get you back somewhere useful."
      {...props}
    />
  );
}

export function ForbiddenPage(props) {
  return (
    <ErrorPage
      code="403"
      accent="rgb(var(--color-warn))"
      accentSoft="rgb(var(--color-warn) / 0.10)"
      onAccent="#10243B"
      heading="You don't have access to this"
      body="This page is restricted. If you think you should be able to see it, check that you're signed in to the right account or ask an admin for access."
      {...props}
    />
  );
}

export default NotFoundPage;