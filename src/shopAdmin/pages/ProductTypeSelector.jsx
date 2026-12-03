import { useNavigate } from "react-router-dom";
import { Package, Layers3, SlidersHorizontal, ArrowRight } from "lucide-react";

export default function ProductTypeSelector() {
  const navigate = useNavigate();

  const types = [
    {
      id: "neutral",
      title: "Standard Product",
      description: "Regular product with single SKU, pricing, and inventory tracking",
      icon: Package,
      color: "bg-olive",
      route: "/v1/products/create",
    },
    {
      id: "variant",
      title: "Variant Product",
      description: "Product with multiple sizes, colors, or other variations",
      icon: SlidersHorizontal,
      color: "bg-blue-500",
      route: "/v1/products/create?type=variant",
    },
    {
      id: "bundle",
      title: "Bundle Product",
      description: "Combination of multiple products sold together",
      icon: Layers3,
      color: "bg-purple-500",
      route: "/v1/bundles/create",
    },
  ];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Choose Product Type</h1>
        <p className="text-sm text-charcoal/50 mt-1">Select the type of product you want to create</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {types.map((type) => (
          <button
            key={type.id}
            type="button"
            onClick={() => navigate(type.route)}
            className="card group hover:shadow-none p-6 text-left transition-all hover:scale-[1.02]"
          >
            <div className={`w-12 h-12 ${type.color} rounded-full flex items-center justify-center mb-4`}>
              <type.icon size={24} className="text-white" />
            </div>
            <h3 className="font-display text-lg font-semibold text-charcoal mb-2">{type.title}</h3>
            <p className="text-sm text-charcoal/60 mb-4">{type.description}</p>
            <div className="flex items-center text-sm font-medium text-olive-dark group-hover:translate-x-1 transition-transform">
              <span>Create</span>
              <ArrowRight size={16} className="ml-1" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
