import type { Metadata, Viewport } from "next";
import "../src/index.css";
import "../src/App.css";
import "../src/features/identification/workflow.css";
import "../src/features/identification/identification.css";
import "../src/components/common/ErrorBoundary.css";
import "../src/components/common/LoadingSpinner.css";
import "../src/components/plant/PlantHistory.css";
import { ServiceWorkerRegistration } from "./ServiceWorkerRegistration";
import { WebVitals } from "./WebVitals";

export const metadata: Metadata = {
  title: "PlantOS",
  description: "Identify plants from a photo and learn how to care for them.",
  applicationName: "PlantOS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "PlantOS",
  },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b2a1d",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a href="#identification-heading" className="skip-link">
          Skip to plant identification
        </a>
        {children}
        <WebVitals />
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
