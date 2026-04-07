/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#eef4ff",
          100: "#dce8ff",
          200: "#bfd4ff",
          300: "#93b5ff",
          400: "#5f8cff",
          500: "#3a65f4",
          600: "#2848cf",
          700: "#2139a8",
          800: "#1f3585",
          900: "#1f3367",
          950: "#111b3d"
        }
      },
      boxShadow: {
        soft: "0 10px 30px rgba(17, 27, 61, 0.12)",
        lift: "0 12px 40px -8px rgba(15, 23, 42, 0.15), 0 4px 16px -4px rgba(59, 130, 246, 0.12)",
        card: "0 8px 32px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(15, 23, 42, 0.04)"
      },
      borderRadius: {
        "4xl": "2rem"
      },
      keyframes: {
        matrixFloat: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-4px)" },
        },
        laserScan: {
          "0%": { top: "-20%" },
          "100%": { top: "100%" },
        },
      },
      animation: {
        matrixFloat: "matrixFloat 4s ease-in-out infinite",
        laserScan: "laserScan 2.5s ease-in-out infinite",
      },
    }
  },
  plugins: []
};
