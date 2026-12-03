import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../contexts/AuthContext";
import LanguageSwitcher from "../../components/LanguageSwitcher";

export default function SettingsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("general");

  const tabs = [
    { id: "general", label: "General" },
    { id: "language", label: "Language" },
  ];

  return (
    <div className="w-full space-y-6">
      <header>
        <h1 className="font-display text-2xl font-semibold text-charcoal">{t('settings.title')}</h1>
        <p className="mt-1 text-sm text-charcoal/60">Manage your account settings and preferences</p>
      </header>

      <div className="card overflow-hidden">
        {/* Tabs */}
        <div className="flex border-b border-charcoal/10">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-6 py-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? "border-b-2 border-olive text-olive"
                  : "text-charcoal/60 hover:text-charcoal"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {activeTab === "general" && (
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-semibold text-charcoal">General Settings</h3>
                <p className="mt-1 text-sm text-charcoal/60">Basic account information</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-charcoal mb-2">Account Code</label>
                  <input
                    type="text"
                    value={user?.account_code || ""}
                    disabled
                    className="field-input bg-charcoal/5"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-charcoal mb-2">Email</label>
                  <input
                    type="email"
                    value={user?.email || ""}
                    disabled
                    className="field-input bg-charcoal/5"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "language" && (
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-semibold text-charcoal">{t('settings.language')}</h3>
                <p className="mt-1 text-sm text-charcoal/60">Choose your preferred language for the interface</p>
              </div>

              <div className="max-w-xs">
                <LanguageSwitcher />
              </div>

              <div className="rounded-field border border-charcoal/10 bg-charcoal/5 p-4">
                <p className="text-sm text-charcoal/70">
                  Your language preference is saved in your browser and will be used automatically when you return.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
