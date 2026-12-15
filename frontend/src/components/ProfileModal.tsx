import { useEffect, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { api, PitchProfile } from "../api/client";

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function ProfileModal({ open, onClose, onChanged }: ProfileModalProps) {
  const [profiles, setProfiles] = useState<PitchProfile[]>([]);
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [productName, setProductName] = useState("");
  const [productDomain, setProductDomain] = useState("");
  const [senderName, setSenderName] = useState("");
  const [senderRole, setSenderRole] = useState("");
  const [valueProp, setValueProp] = useState("");
  const [pricingSummary, setPricingSummary] = useState("");
  const [hasFreeTier, setHasFreeTier] = useState(false);
  const [ctaPrompt, setCtaPrompt] = useState("");

  const populateForm = (p: PitchProfile) => {
    setEditingId(p.id);
    setName(p.name);
    setProductName(p.product_name);
    setProductDomain(p.product_domain);
    setSenderName(p.sender_name);
    setSenderRole(p.sender_role);
    setValueProp(p.value_prop);
    setPricingSummary(p.pricing_summary);
    setHasFreeTier(p.has_free_tier);
    setCtaPrompt(p.cta_prompt);
  };

  const loadProfiles = async () => {
    const list = await api.listProfiles();
    setProfiles(list);
    const active = list.find((p) => p.is_active) || list[0];
    if (active) populateForm(active);
  };

  useEffect(() => {
    if (open) {
      void loadProfiles();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const startNew = () => {
    setEditingId("new");
    setName("");
    setProductName("");
    setProductDomain("");
    setSenderName("Alex");
    setSenderRole("Founder");
    setValueProp("");
    setPricingSummary("Paid plans starting at $99/mo");
    setHasFreeTier(false);
    setCtaPrompt("Open to a quick 3-minute workflow walkthrough tailored to {domain}?");
  };

  const handleActivate = async (id: number) => {
    await api.activateProfile(id);
    await loadProfiles();
    onChanged();
  };

  const handleSave = async () => {
    if (!name.trim() || !productName.trim() || !valueProp.trim()) return;
    setSaving(true);
    try {
      if (editingId === "new") {
        await api.createProfile({
          name: name.trim(),
          product_name: productName.trim(),
          product_domain: productDomain.trim(),
          sender_name: senderName.trim() || "Founder",
          sender_role: senderRole.trim() || "Founder",
          value_prop: valueProp.trim(),
          pricing_summary: pricingSummary.trim(),
          has_free_tier: hasFreeTier,
          cta_prompt: ctaPrompt.trim(),
          activate: true,
        });
      } else if (typeof editingId === "number") {
        await api.updateProfile(editingId, {
          name: name.trim(),
          product_name: productName.trim(),
          product_domain: productDomain.trim(),
          sender_name: senderName.trim(),
          sender_role: senderRole.trim(),
          value_prop: valueProp.trim(),
          pricing_summary: pricingSummary.trim(),
          has_free_tier: hasFreeTier,
          cta_prompt: ctaPrompt.trim(),
        });
        await api.activateProfile(editingId);
      }
      await loadProfiles();
      onChanged();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-lg border border-[#262626] bg-[#0A0A0A]">
        <div className="flex items-center justify-between border-b border-[#1F1F1F] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-white">Pitch Profiles</h2>
            <p className="text-xs text-[#888888]">
              Configure the product, sender persona, pricing rules, and CTA for any GTM campaign.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#888888] hover:bg-[#1A1A1A] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid md:grid-cols-12">
          {/* Left Profiles List */}
          <div className="border-b border-[#1F1F1F] bg-black p-3 md:col-span-4 md:border-b-0 md:border-r">
            <button
              type="button"
              onClick={startNew}
              className="mb-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-[#262626] bg-[#0A0A0A] text-xs font-medium text-white hover:border-[#404040]"
            >
              <Plus className="h-3.5 w-3.5" />
              New Pitch Profile
            </button>
            <div className="space-y-1 max-h-[340px] overflow-y-auto">
              {profiles.map((p) => (
                <div
                  key={p.id}
                  onClick={() => populateForm(p)}
                  className={`cursor-pointer rounded-md border px-2.5 py-2 text-xs transition ${
                    editingId === p.id
                      ? "border-[#404040] bg-[#141414]"
                      : "border-transparent hover:bg-[#0F0F0F]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate font-medium text-white">{p.name}</span>
                    {p.is_active ? (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    ) : null}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10px] text-[#737373]">
                    {p.product_name}
                  </div>
                  {!p.is_active ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleActivate(p.id);
                      }}
                      className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-[#A1A1A1] hover:text-white"
                    >
                      <Check className="h-3 w-3" /> Set Active
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          {/* Right Form */}
          <div className="space-y-3 p-4 text-xs md:col-span-8">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[#888888]">Campaign / Profile Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. DevTools Outbound Q1"
                  className="h-8 w-full rounded-md border border-[#262626] bg-black px-2.5 text-white outline-none focus:border-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#888888]">Product / Brand Name</label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g. Acme Flow"
                  className="h-8 w-full rounded-md border border-[#262626] bg-black px-2.5 text-white outline-none focus:border-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-[#888888]">Product Domain</label>
                <input
                  type="text"
                  value={productDomain}
                  onChange={(e) => setProductDomain(e.target.value)}
                  placeholder="acme.ai"
                  className="h-8 w-full rounded-md border border-[#262626] bg-black px-2.5 font-mono text-white outline-none focus:border-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#888888]">Sender Name</label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Alex"
                  className="h-8 w-full rounded-md border border-[#262626] bg-black px-2.5 text-white outline-none focus:border-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#888888]">Sender Role</label>
                <input
                  type="text"
                  value={senderRole}
                  onChange={(e) => setSenderRole(e.target.value)}
                  placeholder="Founder"
                  className="h-8 w-full rounded-md border border-[#262626] bg-black px-2.5 text-white outline-none focus:border-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[#888888]">Value Proposition</label>
              <textarea
                rows={2}
                value={valueProp}
                onChange={(e) => setValueProp(e.target.value)}
                placeholder="What problem do you solve and what manual work or hire does it replace?"
                className="w-full rounded-md border border-[#262626] bg-black p-2.5 text-white outline-none focus:border-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-3 items-end">
              <div className="col-span-2">
                <label className="mb-1 block text-[#888888]">Pricing Summary</label>
                <input
                  type="text"
                  value={pricingSummary}
                  onChange={(e) => setPricingSummary(e.target.value)}
                  placeholder="$99/mo starter, 7-day trial"
                  className="h-8 w-full rounded-md border border-[#262626] bg-black px-2.5 text-white outline-none focus:border-white"
                />
              </div>
              <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-[#262626] bg-black px-2.5 text-[#D4D4D4]">
                <input
                  type="checkbox"
                  checked={hasFreeTier}
                  onChange={(e) => setHasFreeTier(e.target.checked)}
                />
                <span>Has Free Tier</span>
              </label>
            </div>

            <div>
              <label className="mb-1 block text-[#888888]">
                Default CTA (supports {"{domain}"}, {"{company}"}, {"{product}"})
              </label>
              <input
                type="text"
                value={ctaPrompt}
                onChange={(e) => setCtaPrompt(e.target.value)}
                className="h-8 w-full rounded-md border border-[#262626] bg-black px-2.5 text-white outline-none focus:border-white"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#1F1F1F] pt-3">
              <button
                type="button"
                onClick={onClose}
                className="h-8 rounded-md border border-[#262626] bg-black px-3 text-[#D4D4D4] hover:border-[#404040]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="h-8 rounded-md bg-white px-4 font-medium text-black hover:bg-[#E5E5E5] disabled:opacity-50"
              >
                {saving ? "Saving..." : editingId === "new" ? "Create & Activate" : "Save & Activate"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
