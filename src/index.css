@import url('https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,300;0,14..32,400;0,14..32,500;0,14..32,600;0,14..32,700;0,14..32,800;0,14..32,900;1,14..32,400&display=swap');

@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --background: 38 35% 97%;
    --foreground: 20 20% 10%;
    --card: 0 0% 100%;
    --card-foreground: 20 20% 10%;
    --popover: 0 0% 100%;
    --popover-foreground: 20 20% 10%;
    --primary: 38 75% 44%;
    --primary-foreground: 0 0% 100%;
    --secondary: 38 20% 92%;
    --secondary-foreground: 20 15% 25%;
    --muted: 38 20% 93%;
    --muted-foreground: 20 10% 46%;
    --accent: 38 75% 44%;
    --accent-foreground: 0 0% 100%;
    --destructive: 0 72% 51%;
    --destructive-foreground: 0 0% 100%;
    --border: 38 15% 87%;
    --input: 38 20% 92%;
    --ring: 38 75% 44%;
    --radius: 0.75rem;
    --success: 142 60% 42%;
    --warning: 38 85% 50%;
    --danger: 0 72% 51%;
  }

  .dark {
    --background: 20 14% 5%;
    --foreground: 38 25% 92%;
    --card: 20 12% 8%;
    --card-foreground: 38 25% 92%;
    --popover: 20 12% 9%;
    --popover-foreground: 38 25% 92%;
    --primary: 38 82% 54%;
    --primary-foreground: 20 14% 5%;
    --secondary: 20 10% 12%;
    --secondary-foreground: 38 15% 72%;
    --muted: 20 10% 11%;
    --muted-foreground: 38 8% 48%;
    --accent: 38 82% 54%;
    --accent-foreground: 20 14% 5%;
    --destructive: 0 65% 55%;
    --destructive-foreground: 0 0% 100%;
    --border: 20 10% 16%;
    --input: 20 10% 12%;
    --ring: 38 82% 54%;
    --success: 142 55% 48%;
    --warning: 38 85% 55%;
    --danger: 0 65% 55%;
  }
}

@layer base {
  * {
    border-color: hsl(var(--border));
    box-sizing: border-box;
  }

  html {
    scroll-behavior: smooth;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    text-rendering: optimizeLegibility;
  }

  body {
    background-color: hsl(var(--background));
    color: hsl(var(--foreground));
    font-family: "Inter", system-ui, sans-serif;
    font-feature-settings: "cv02", "cv03", "cv04", "cv11";
    line-height: 1.5;
    overflow-x: hidden;
    min-height: 100dvh;
  }

  #root {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }

  h1, h2, h3 {
    letter-spacing: -0.02em;
    line-height: 1.25;
  }
}

/* ── Scrollbars ─────────────────────────────────────────────── */
::-webkit-scrollbar { width: 3px; height: 3px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: hsl(var(--border)); border-radius: 2px; }

/* ── Number inputs ──────────────────────────────────────────── */
input[type="number"]::-webkit-inner-spin-button,
input[type="number"]::-webkit-outer-spin-button {
  -webkit-appearance: none;
}

/* ── Page transition (CSS fallback) ────────────────────────── */
.page-transition {
  animation: fadeInUp 0.2s ease-out both;
}

/* ── Animations ─────────────────────────────────────────────── */
@keyframes fadeInUp {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0);    }
}

@keyframes fadeIn {
  from { opacity: 0; }
  to   { opacity: 1; }
}

@keyframes slideInRight {
  from { opacity: 0; transform: translateX(16px); }
  to   { opacity: 1; transform: translateX(0);    }
}

@keyframes scaleIn {
  from { opacity: 0; transform: scale(0.96); }
  to   { opacity: 1; transform: scale(1);    }
}

@keyframes pulse-soft {
  0%, 100% { opacity: 1; }
  50%       { opacity: 0.5; }
}

@keyframes shimmer {
  from { background-position: -200% center; }
  to   { background-position:  200% center; }
}

/* ── Utility classes ─────────────────────────────────────────── */
.pulse-soft {
  animation: pulse-soft 2s ease-in-out infinite;
}

.animate-scale-in {
  animation: scaleIn 0.18s ease-out both;
}

.animate-slide-right {
  animation: slideInRight 0.2s ease-out both;
}

/* Shimmer skeleton loading */
.skeleton {
  background: linear-gradient(
    90deg,
    hsl(var(--secondary)) 25%,
    hsl(var(--muted))      50%,
    hsl(var(--secondary)) 75%
  );
  background-size: 200% auto;
  animation: shimmer 1.5s linear infinite;
  border-radius: 0.5rem;
}

/* ── Bottom nav safe area ───────────────────────────────────── */
.bottom-nav {
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

/* ── Modals ─────────────────────────────────────────────────── */
.modal-backdrop {
  animation: fadeIn 0.15s ease-out both;
}

.modal-content {
  animation: scaleIn 0.18s ease-out both;
}

/* ── Tactile buttons ────────────────────────────────────────── */
button:active {
  transition: transform 0.08s ease;
}

/* ── Card hover transitions ─────────────────────────────────── */
.card-interactive {
  transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
}
.card-interactive:hover {
  border-color: hsl(var(--primary) / 0.2);
}
.card-interactive:active {
  transform: scale(0.99);
}

/* ── Progress bar animation ─────────────────────────────────── */
@keyframes progress-grow {
  from { width: 0%; }
}
.progress-fill {
  animation: progress-grow 0.7s cubic-bezier(0.4, 0, 0.2, 1) both;
  transition: width 0.6s cubic-bezier(0.4, 0, 0.2, 1);
}

/* ── Focus ring ─────────────────────────────────────────────── */
input:focus, textarea:focus, select:focus {
  outline: none;
  box-shadow: 0 0 0 2px hsl(var(--primary) / 0.25);
}

/* ── No scrollbar utility ───────────────────────────────────── */
.no-scrollbar::-webkit-scrollbar { display: none; }
.no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
