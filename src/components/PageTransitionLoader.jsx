import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import ShoppilotLoader from "./ShoppilotLoader";

/**
 * PageTransitionLoader - Shows loading animation during route transitions
 * 
 * Usage: Place this component at the top level of your app to show
 * a loading animation when navigating between pages.
 */
export default function PageTransitionLoader() {
  const [isLoading, setIsLoading] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setIsLoading(true);
    setIsVisible(true);
    
    const fadeOutTimer = setTimeout(() => {
      setIsVisible(false);
    }, 600); // Start fading out after 600ms
    
    const completeTimer = setTimeout(() => {
      setIsLoading(false);
    }, 800); // Complete transition after 800ms

    return () => {
      clearTimeout(fadeOutTimer);
      clearTimeout(completeTimer);
    };
  }, [location.pathname]);

  if (!isLoading) return null;

  return (
    <div 
      className={`page-transition-overlay ${isVisible ? 'opacity-100' : 'opacity-0'}`}
    >
      <ShoppilotLoader 
        size={120} 
        duration={1800} 
        label="Loading..." 
        fullscreen 
      />
    </div>
  );
}