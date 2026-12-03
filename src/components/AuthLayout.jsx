import { Boxes, BarChart3, Eye, EyeOff, Moon, ShoppingCart, Sun } from "lucide-react";
import brandMark from "../assets/solvera-mark.png";
import { useTheme } from "../hooks/useTheme";

// Shared shell for the Login and Register pages.
//   <AuthLayout title subtitle quote footer>{form}</AuthLayout>
// Also exports AuthField (labelled input with an icon) and PasswordToggle.
// Put this file at src/components/AuthLayout.jsx and the logo at src/assets/solvera-mark.png.

const FEATURES = [
  { icon: ShoppingCart, text: "Fast, touch-friendly point of sale" },
  { icon: Boxes, text: "Live stock across every branch" },
  { icon: BarChart3, text: "Clear sales insights, every day" },
];

function ThemeToggle() {
  const { isDark, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-charcoal/10 bg-ivory text-charcoal/60 transition-colors hover:bg-softlime hover:text-charcoal"
    >
      {isDark ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
    </button>
  );
}

export function AuthField({ id, label, icon: Icon, trailing, className = "", ...inputProps }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="relative">
        {Icon && (
          <Icon
            className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-charcoal/40"
            strokeWidth={1.75}
          />
        )}
        <input
          id={id}
          name={id}
          className={`field-input h-11 ${Icon ? "pl-11" : ""} ${trailing ? "pr-14" : ""} ${className}`}
          {...inputProps}
        />
        {trailing && <div className="absolute right-1.5 top-1/2 -translate-y-1/2">{trailing}</div>}
      </div>
    </div>
  );
}

export function PasswordToggle({ shown, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? "Hide password" : "Show password"}
      className="flex h-9 w-9 items-center justify-center rounded-full text-charcoal/50 transition-colors hover:bg-softlime hover:text-olive"
    >
      {shown ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
    </button>
  );
}

export default function AuthLayout({ title, subtitle, quote, footer, children }) {
  return (
    <div className="app-bg min-h-screen lg:fixed lg:inset-0 lg:flex lg:min-h-0 lg:gap-[2.5vw] lg:p-[2.5vw]">
      {/* ---------- Brand panel (desktop) ---------- */}
      <aside
        className="relative isolate hidden flex-none flex-col justify-between overflow-hidden rounded-[32px] p-10 text-white lg:flex xl:p-12 lg:w-[42%] lg:max-w-[620px]"
        style={{ backgroundImage: "linear-gradient(155deg, #10243B 0%, #08734F 48%, #15966B 125%)" }}
      >
        {/* soft glows + watermark */}
        <div className="pointer-events-none absolute -right-24 -top-24 -z-10 h-80 w-80 rounded-full bg-[#15966B]/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 -z-10 h-96 w-96 rounded-full bg-[#15966B]/15 blur-3xl" />
        <img
          src={brandMark}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -right-20 -z-10 w-[420px] opacity-[0.06] brightness-0 invert"
        />

        {/* Lockup */}
        <div className="flex items-center gap-3.5">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white shadow-lg shadow-black/25">
            <img src={brandMark} alt="" className="h-9 w-9 object-contain" />
          </span>
          <span className="leading-none">
            <span className="block font-display text-[26px] font-bold tracking-tight">Solvera</span>
            <span className="mt-1.5 block text-[10px] font-semibold tracking-[0.34em] text-[#3FD8A2]">RETAIL</span>
          </span>
        </div>

        {/* Headline + features */}
        <div className="flex flex-1 flex-col justify-center py-8">
          <h2 className="font-display text-[40px] font-bold leading-[1.08] tracking-tight xl:text-[44px]">
            Smarter Retail.
            <br />
            <span className="text-[#3FD8A2]">Better Business.</span>
          </h2>
          <ul className="mt-9 hidden space-y-3.5 [@media(min-height:720px)]:block">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-[15px] text-white/80">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-white/10 text-[#3FD8A2]">
                  <Icon size={18} strokeWidth={1.75} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        {/* Testimonial + legal */}
        <div>
          {quote && (
            <figure className="rounded-3xl border border-white/10 bg-white/[0.06] p-6 backdrop-blur-sm">
              <blockquote className="text-[15px] leading-relaxed text-white/90">“{quote.text}”</blockquote>
              <figcaption className="mt-3 text-sm text-[#3FD8A2]">{quote.author}</figcaption>
            </figure>
          )}
          <p className="mt-6 text-xs text-white/40">© 2026 Solvera Retail. All rights reserved.</p>
        </div>
      </aside>

      {/* ---------- Form panel: centered card, 440px of form inside ---------- */}
      <main className="scrollbar-hide relative flex min-h-screen flex-1 overflow-y-auto lg:min-h-0">
        {/* 520px card minus 2 x 40px padding = 440px form */}
        <div className="m-auto w-full max-w-[520px] px-5 py-8 lg:p-0">
          {/* Brand lockup on small screens */}
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white shadow-soft ring-1 ring-charcoal/10">
              <img src={brandMark} alt="" className="h-8 w-8 object-contain" />
            </span>
            <span className="leading-none">
              <span className="block font-display text-2xl font-bold tracking-tight text-charcoal">Solvera</span>
              <span className="mt-1 block text-[10px] font-semibold tracking-[0.34em] text-olive-dark">RETAIL</span>
            </span>
          </div>

          <div className="rounded-[28px] border border-charcoal/10 bg-ivory px-7 py-8 shadow-soft sm:px-10">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="font-display text-[28px] font-bold tracking-tight text-charcoal">{title}</h1>
                <p className="mt-1.5 text-sm text-charcoal/60">{subtitle}</p>
              </div>
              <ThemeToggle />
            </div>
            <div className="mt-6">{children}</div>
          </div>

          {footer && <p className="mt-6 text-center text-sm text-charcoal/60">{footer}</p>}
        </div>
      </main>
    </div>
  );
}