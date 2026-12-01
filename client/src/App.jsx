import { lazy, Suspense, useEffect, useRef } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import Footer from "./components/Footer.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Spinner from "./components/Spinner.jsx";
import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import Book from "./pages/Book.jsx";
import TokenSuccess from "./pages/TokenSuccess.jsx";
import NotFound from "./pages/NotFound.jsx";

const Track = lazy(() => import("./pages/Track.jsx"));
const Staff = lazy(() => import("./pages/Staff.jsx"));
const Admin = lazy(() => import("./pages/Admin.jsx"));

const TITLES = {
  "/": "SahiSewaQ: Right service, zero waiting",
  "/book": "Book a token",
  "/token": "Your token",
  "/track": "Track your token",
  "/login": "Staff login",
  "/staff": "Staff dashboard",
  "/admin": "Admin dashboard",
};

export default function App() {
  const { pathname } = useLocation();
  const mainRef = useRef(null);
  const firstRender = useRef(true);

  useEffect(() => {
    document.title =
      pathname === "/" ? TITLES["/"] : `${TITLES[pathname] ?? "Page not found"} | SahiSewaQ`;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  const skipToContent = (e) => {
    e.preventDefault();
    mainRef.current?.focus();
  };

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        onClick={skipToContent}
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-brand-navy focus:shadow-lg"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main" ref={mainRef} tabIndex={-1} className="flex-1">
        <Suspense fallback={<Spinner />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/book" element={<Book />} />
            <Route path="/token" element={<TokenSuccess />} />
            <Route path="/track" element={<Track />} />
            <Route path="/login" element={<Login />} />
            <Route
              path="/staff"
              element={
                <ProtectedRoute roles={["staff"]}>
                  <Staff />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute roles={["admin"]}>
                  <Admin />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}