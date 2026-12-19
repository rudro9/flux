import { useState, useCallback } from "react";
import { AnimatePresence } from "motion/react";
import Loader from "./components/ui/Loader";
import Navbar from "./components/navigation/Navbar";
import LiquidBackground from "./components/hero/LiquidBackground";
import Hero from "./components/hero/Hero";
import Workspace from "./components/transfer/Workspace";
import HowItWorks from "./components/sections/HowItWorks";
import Privacy from "./components/sections/Privacy";
import Features from "./components/sections/Features";
import Technology from "./components/sections/Technology";
import Faq from "./components/sections/Faq";
import Footer from "./components/sections/Footer";
import ErrorBoundary from "./components/ui/ErrorBoundary";

export default function App() {
  const [loading, setLoading] = useState(true);
  const done = useCallback(() => setLoading(false), []);
  return (
    <>
      <AnimatePresence>{loading && <Loader key="loader" onDone={done} />}</AnimatePresence>
      <LiquidBackground />
      {!loading && (
        <>
          <Navbar />
          <main>
            <Hero />
            <ErrorBoundary><Workspace /></ErrorBoundary>
            <HowItWorks />
            <Privacy />
            <Features />
            <Technology />
            <Faq />
          </main>
          <Footer />
        </>
      )}
    </>
  );
}
