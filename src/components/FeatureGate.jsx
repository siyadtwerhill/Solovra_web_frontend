import { useFeatures } from "../hooks/useFeatures";

export default function FeatureGate({ feature, children }) {
  const { features } = useFeatures();
  if (features[feature] !== true) {
    return (
      <div className="p-8 text-center text-charcoal/50">
        This feature is turned off for your shop. The shop owner can turn it on in Settings.
      </div>
    );
  }
  return children;
}
