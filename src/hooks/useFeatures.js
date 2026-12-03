import { useAuth } from "../contexts/AuthContext";

export function useFeatures() {
  const { user } = useAuth();
  const features = user?.features ?? {};
  return {
    features,
    returnsEnabled: features.returns === true,
    cashEnabled: features.cash_register === true,
  };
}
