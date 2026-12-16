export const customStyles = `
  @keyframes gloss-sweep {
    0% { transform: translateX(-150%) skewX(-25deg); }
    30% { transform: translateX(150%) skewX(-25deg); }
    100% { transform: translateX(150%) skewX(-25deg); }
  }
  .animate-gloss {
    animation: gloss-sweep 4s ease-in-out infinite;
  }
  @keyframes float {
    0%, 100% { transform: translateY(0px) rotate(0deg); }
    50% { transform: translateY(-10px) rotate(1deg); }
  }
  .animate-float {
    animation: float 6s ease-in-out infinite;
  }
  @keyframes scanline {
    0% { transform: translateY(-100%); }
    100% { transform: translateY(100%); }
  }
  .animate-scan {
    animation: scanline 3s linear infinite;
  }
  .glass-card {
    background: rgba(255, 255, 255, 0.85);
    backdrop-filter: blur(16px);
    border: 1px solid rgba(255, 255, 255, 0.4);
  }
  .glass-card-dark {
    background: rgba(15, 23, 42, 0.85);
    backdrop-filter: blur(16px);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }
  .gold-glow {
    box-shadow: 0 0 50px -5px rgba(245, 158, 11, 0.25);
  }
  .gold-glow-hover:hover {
    box-shadow: 0 0 60px -5px rgba(245, 158, 11, 0.45);
  }
  /* A brief gold halo every three seconds, without moving the CTA or changing its text. */
  @keyframes flight-plan-pulse {
    0%, 36%, 100% { box-shadow: 0 6px 24px rgba(15,23,42,.28), 0 0 0 0 rgba(251,191,36,0); }
    8% { box-shadow: 0 6px 24px rgba(15,23,42,.28), 0 0 0 3px rgba(251,191,36,.65); }
    30% { box-shadow: 0 6px 24px rgba(15,23,42,.28), 0 0 0 10px rgba(251,191,36,0); }
  }
  @media (prefers-reduced-motion: no-preference) {
    [data-testid="floating-flight-plan"][aria-hidden="false"]:not(:hover):not(:focus-visible) {
      animation: flight-plan-pulse 3s ease-out infinite;
    }
  }
  /* Custom scrollbar */
  ::-webkit-scrollbar {
    width: 8px;
  }
  ::-webkit-scrollbar-track {
    background: #0f172a;
  }
  ::-webkit-scrollbar-thumb {
    background: #f59e0b;
    border-radius: 4px;
  }
`;