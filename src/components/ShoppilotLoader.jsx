import React, { useEffect, useId, useRef } from "react";

/**
 * ShoppilotLoader — animated Shoppilot mark for use as a loading state.
 *
 * The mark sits dim like it's powered down, a current of light traces along
 * the edges of each ribbon, then the whole thing flashes bright the instant
 * the circuit completes a lap.
 *
 * Usage:
 *   <ShoppilotLoader />
 *   <ShoppilotLoader size={140} />
 *   <ShoppilotLoader size={96} duration={1600} label="Loading products…" />
 *   <ShoppilotLoader fullscreen />                 // centered overlay, dark backdrop
 *   <ShoppilotLoader fullscreen backdrop="#fff" /> // light backdrop
 *
 * Props:
 *   size        number   px width/height of the mark. Default 120.
 *   duration    number   ms per trace lap. Lower = faster. Default 2200.
 *   label       string   optional caption under the mark.
 *   fullscreen  bool     render as a fixed, centered, full-screen overlay.
 *   backdrop    string   overlay background (fullscreen only). Default dark navy.
 *   className   string   extra class on the root element.
 */

const VB = 1250;

// Draw order matters: right + left pieces sit underneath the top/bottom ribbons.
const PATHS = {
  right:
    "M650 505 C650 465 690 433 725 433 C745 433 758 440 770 446 L1060 605 C1095 628 1108 665 1108 690 L1108 810 C1108 855 1080 890 1030 915 C1045 905 1058 895 1058 870 C1058 860 1050 845 1030 830 L890 748 L685 625 C660 610 650 585 650 565 Z",
  left:
    "M230 295 C185 315 153 355 153 395 L153 520 C153 555 175 580 200 595 L495 765 C525 780 560 785 585 765 C605 745 613 720 613 700 L613 650 C613 620 600 595 575 578 L358 458 L230 385 C210 372 200 355 200 340 C200 318 215 305 230 295 Z",
  bottom:
    "M153 690 C153 665 170 652 190 652 C197 652 203 655 208 658 L585 876 C610 888 645 890 668 870 L890 748 L1030 830 C1050 845 1058 860 1058 870 C1058 895 1045 905 1030 915 L690 1115 C660 1135 600 1135 565 1115 L205 905 C175 888 153 855 153 815 Z",
  top:
    "M235 290 L565 100 C600 80 660 78 705 100 L1050 300 C1090 325 1108 365 1108 400 L1108 490 C1108 525 1085 545 1055 543 C1040 542 1030 535 1030 535 L685 335 C655 318 605 318 580 335 L358 458 L230 385 C210 372 200 355 200 340 C200 318 215 300 235 290 Z",
};

const ORDER = ["right", "left", "bottom", "top"];

export default function ShoppilotLoader({
  size = 120,
  duration = 2200,
  label,
  fullscreen = false,
  backdrop = "rgba(7, 13, 26, 0.95)",
  className = "",
}) {
  const uid = useId().replace(/:/g, "");
  const id = (n) => `sp-${n}-${uid}`;
  const svgRef = useRef(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduce) return;

    const anims = [];

    // Traveling light along each piece's outline.
    svg.querySelectorAll("[data-trace]").forEach((path) => {
      const len = path.getTotalLength();
      path.style.strokeDasharray = `${len * 0.16} ${len * 0.84}`;
      anims.push(
        path.animate(
          [{ strokeDashoffset: 0 }, { strokeDashoffset: -len }],
          { duration, iterations: Infinity, easing: "linear" }
        )
      );
    });

    // Base fill brightens when the circuit completes.
    const base = svg.querySelector("[data-base]");
    if (base) {
      anims.push(
        base.animate(
          [
            { opacity: 0.5, offset: 0 },
            { opacity: 0.5, offset: 0.85 },
            { opacity: 1, offset: 0.93 },
            { opacity: 0.5, offset: 1 },
          ],
          { duration, iterations: Infinity, easing: "linear" }
        )
      );
    }

    // Soft bloom on the same beat.
    const bloom = svg.querySelector("[data-bloom]");
    if (bloom) {
      anims.push(
        bloom.animate(
          [
            { opacity: 0, offset: 0 },
            { opacity: 0, offset: 0.85 },
            { opacity: 0.55, offset: 0.93 },
            { opacity: 0, offset: 1 },
          ],
          { duration, iterations: Infinity, easing: "linear" }
        )
      );
    }

    return () => anims.forEach((a) => a.cancel());
  }, [duration]);

  const root = (
    <div
      className={`shoppilot-loader ${className}`}
      role="status"
      aria-live="polite"
      aria-label={label || "Loading"}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VB} ${VB}`}
        width={size}
        height={size}
        xmlns="http://www.w3.org/2000/svg"
        style={{ overflow: "visible", display: "block" }}
      >
        <defs>
          <linearGradient id={id("top")} gradientUnits="userSpaceOnUse" x1="230" y1="330" x2="1050" y2="430">
            <stop offset="0" stopColor="#02ee94" />
            <stop offset="0.45" stopColor="#039a75" />
            <stop offset="1" stopColor="#021a4a" />
          </linearGradient>
          <linearGradient id={id("left")} gradientUnits="userSpaceOnUse" x1="200" y1="380" x2="600" y2="680">
            <stop offset="0" stopColor="#04305a" />
            <stop offset="1" stopColor="#021a4a" />
          </linearGradient>
          <linearGradient id={id("bottom")} gradientUnits="userSpaceOnUse" x1="200" y1="800" x2="1040" y2="880">
            <stop offset="0" stopColor="#021a4a" />
            <stop offset="0.5" stopColor="#039a75" />
            <stop offset="1" stopColor="#02e592" />
          </linearGradient>
          <linearGradient id={id("right")} gradientUnits="userSpaceOnUse" x1="680" y1="500" x2="1100" y2="820">
            <stop offset="0" stopColor="#05a06c" />
            <stop offset="1" stopColor="#055f4c" />
          </linearGradient>
          <filter id={id("glow")} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="14" />
          </filter>
          <filter id={id("bloom")} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="30" />
          </filter>
        </defs>

        {/* flash bloom */}
        <g data-bloom opacity="0" filter={`url(#${id("bloom")})`}>
          {ORDER.map((k) => (
            <path key={k} d={PATHS[k]} fill="#14f0a0" />
          ))}
        </g>

        {/* dim powered-down base */}
        <g data-base opacity="0.5">
          {ORDER.map((k) => (
            <path key={k} d={PATHS[k]} fill={`url(#${id(k)})`} />
          ))}
        </g>

        {/* glow pass */}
        <g
          fill="none"
          stroke="#19f2a6"
          strokeWidth="64"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={`url(#${id("glow")})`}
          opacity="0.8"
        >
          {ORDER.map((k) => (
            <path key={k} data-trace d={PATHS[k]} />
          ))}
        </g>

        {/* crisp core pass */}
        <g
          fill="none"
          stroke="#c9ffe8"
          strokeWidth="24"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {ORDER.map((k) => (
            <path key={k} data-trace d={PATHS[k]} />
          ))}
        </g>
      </svg>

      {label && <span className="shoppilot-loader__label">{label}</span>}

      <style>{`
        .shoppilot-loader {
          display: inline-flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 14px;
          transition: opacity 300ms ease-in-out;
        }
        .shoppilot-loader__label {
          font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI",
            sans-serif;
          font-size: 13px;
          color: #6fd8b0;
          letter-spacing: 0.01em;
          transition: opacity 300ms ease-in-out;
        }
        .shoppilot-loader-overlay {
          position: fixed;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
          backdrop-filter: blur(4px);
          transition: opacity 300ms ease-in-out;
        }
      `}</style>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="shoppilot-loader-overlay" style={{ background: backdrop }}>
        {root}
      </div>
    );
  }
  return root;
}