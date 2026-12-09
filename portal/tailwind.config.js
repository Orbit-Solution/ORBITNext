/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        orbit: {
          canvas: "#04060e",
          surface: "#0b0e1a",
          elevated: "#131926",
          primary: "#1955fd",
          cyan: "#32d7fe",
        },
      },
    },
  },
  plugins: [],
};
