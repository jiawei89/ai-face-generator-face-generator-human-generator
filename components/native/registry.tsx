import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RandomFaceGeneratorPage from "./RandomFaceGeneratorPage";
import HowAiFaceGenerationWorksPage from "./HowAiFaceGenerationWorksPage";
import AiFacesForMockupsPage from "./AiFacesForMockupsPage";
import AiImageToHumanGeneratorPage from "./AiImageToHumanGeneratorPage";
import FacesForTestDataPage from "./FacesForTestDataPage";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";
import AiHumanGeneratorPage from "./AiHumanGeneratorPage";
import AiFaceGeneratorFromPhotoPage from "./AiFaceGeneratorFromPhotoPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/random-face-generator/": RandomFaceGeneratorPage,
  "/how-ai-face-generation-works/": HowAiFaceGenerationWorksPage,
  "/ai-faces-for-mockups/": AiFacesForMockupsPage,
  "/ai-image-to-human-generator/": AiImageToHumanGeneratorPage,
  "/faces-for-test-data/": FacesForTestDataPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
  "/ai-human-generator/": AiHumanGeneratorPage,
  "/ai-face-generator-from-photo/": AiFaceGeneratorFromPhotoPage,
};

