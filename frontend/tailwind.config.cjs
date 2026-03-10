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
        soft: "0 10px 30px rgba(17, 27, 61, 0.12)"
      }
    }
  },
  plugins: []
};
