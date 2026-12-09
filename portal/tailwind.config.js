/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        orbit: {
          canvas: "#060913",
          surface: "#0d1221",
          elevated: "#151c31",
          primary: "#2563eb",
          cyan: "#06b6d4",
          glow: "#38bdf8",
        },
      },
      boxShadow: {
        "orbit-card": "0 20px 50px -15px rgba(2, 6, 23, 0.35)",
        "orbit-glow": "0 0 40px -10px rgba(37, 99, 235, 0.35)",
      },
    },
  },
  plugins: [],
};
