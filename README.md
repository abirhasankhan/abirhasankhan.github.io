# ABIR KHAN Portfolio

Welcome to my portfolio! This is a personal portfolio website showcasing my projects, skills, and experience in web development. Designed with a mobile-responsive layout, it provides an engaging and interactive experience for visitors.

## Table of Contents

- [Features](#features)
- [Demo](#demo)
- [Technologies Used](#technologies-used)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Available Scripts](#available-scripts)
- [Deployment](#deployment)
- [License](#license)
  
## Features

- **Dark/Light Mode Toggle**: Switch between dark and light themes to match your preference.
- **Mobile-Responsive Navbar**: A responsive navigation bar that collapses on smaller screens.
- **Animated Components**: Smooth transitions and animations powered by Framer Motion.
- **Interactive Project Display**: Detailed project descriptions and images, with quick links to source code.

## Demo

You can view the live site at: [https://abirkhan.is-a.dev/](https://abirkhan.is-a.dev/)

## Technologies Used

- **React**: For building the user interface.
- **React Router**: For seamless routing between pages.
- **Tailwind CSS**: For a custom, responsive UI design.
- **Framer Motion**: For animation effects.
- **GitHub Pages**: For deployment.

## Getting Started

To get a local copy up and running, follow these steps.

### Prerequisites

Make sure you have the following installed on your local machine:
- Node.js 18 or later (CI uses Node 24)
- npm (Node Package Manager) or yarn

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/abirhasankhan/abirhasankhan.github.io.git
   cd abirhasankhan.github.io
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```
   or if you're using yarn:
   ```bash
   yarn install
   ```

### Running the Application

To run the project in development mode:
```bash
npm run dev
```

Then, open [http://localhost:5173](http://localhost:5173) to view it in your browser.

### Environment Variables (optional)

The contact form uses [EmailJS](https://www.emailjs.com/). Its IDs default to the site's own account; to use a different one, copy `.env.example` to `.env` and fill in the `VITE_EMAILJS_*` values.

## Project Structure

```bash
├── .github/workflows/         # GitHub Actions deploy workflow
├── public/                    # Static files (CV, favicon, background music)
├── src/                       # Source files
│   ├── assets/                # Assets
│   ├── components/            # Sections and shared UI (Header, Footer, HeroSection, ...)
│   ├── data/                  # Project data (projects.js)
│   ├── images/                # Project screenshots and logos
│   ├── pages/                 # Routed pages (Portfolio, Jobakun, wp-plugin/SprozPlayerPage)
│   ├── App.jsx                # Layout: navbar, footer, dark mode, music, section scrolling
│   └── main.jsx               # Entry point and routes (HashRouter)
└── README.md
```

## Available Scripts

In the project directory, you can run:

- **`npm run dev`**: Runs the app in development mode.
- **`npm run build`**: Builds the app for production in the `dist` folder.
- **`npm run preview`**: Serves the production build locally.
- **`npm run lint`**: Runs ESLint.

## Deployment

This project is deployed on GitHub Pages automatically. Every push to `main` runs the workflow in `.github/workflows/deploy.yml`, which builds the site, adds the `CNAME` for the custom domain `abirkhan.is-a.dev`, and publishes `dist/` to the `gh-pages` branch.

GitHub Pages must be set to serve from the `gh-pages` branch.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.


