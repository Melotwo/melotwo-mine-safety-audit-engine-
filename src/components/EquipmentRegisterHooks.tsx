import React from 'react';
import {
  Wrench,
  Plus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  CalendarClock
} from 'lucide-react';
import {
  EquipmentRegisterCategory,
  EquipmentRegisterEntry,
  EquipmentRegisterSlot,
  InspectionFrequency,
  SafetyFileRegime
} from '../types/tenderTypes';
import {
  EQUIPMENT_REGISTER_CATALOG,
  INSPECTION_FREQUENCY_LABELS,
  computeEquipmentItemStatus,
  getEquipmentCategoryRef,
  getSuggestedRegisterCategories
} from '../services/statutoryRegimeService';

export interface EquipmentRegisterHooksProps {
  regime: SafetyFileRegime;
  selectedTrades: string[];
  equipmentRegisters: EquipmentRegisterSlot[];
  onChange: React.Dispatch<React.SetStateAction<EquipmentRegisterSlot[]>>;
}

const FREQUENCIES = Object.keys(INSPECTION_FREQUENCY_LABELS) as InspectionFrequency[];

export const EquipmentRegisterHooks: React.FC<EquipmentRegisterHooksProps> = ({
  regime,
  selectedTrades,
  equipmentRegisters,
  onChange
}) => {
  const suggestedSet = new Set(getSuggestedRegisterCategories(selectedTrades, regime));

  const getSlot = (category: EquipmentRegisterCategory): EquipmentRegisterSlot =>
    equipmentRegisters.find(s => s.category === category) || { category, enabled: false, items: [] };

  const handleToggleSlot = (category: EquipmentRegisterCategory) => {
    const catMeta = EQUIPMENT_REGISTER_CATALOG.find(c => c.category === category);
    onChange(prev => {
      const exists = prev.find(s => s.category === category);
      if (exists) {
        return prev.map(s => {
          if (s.category !== category) return s;
          const nextEnabled = !s.enabled;
          const nextItems =
            nextEnabled && s.items.length === 0 && catMeta
              ? catMeta.sampleItems.map((sample, idx) => ({
                  id: `eq-${category}-${Date.now()}-${idx}`,
                  assetCode: sample.assetCode,
                  description: sample.description,
                  locationOrArea: 'Site / Active Work Zone',
                  frequency: sample.frequency,
                  lastInspectionDate: '',
                  nextDueOrExpiryDate: '',
                  responsiblePerson: '',
                  certificateRef: '',
                  status: 'PENDING' as const
                }))
              : s.items;
          return { ...s, enabled: nextEnabled, items: nextItems };
        });
      }
      return [
        ...prev,
        {
          category,
          enabled: true,
          items: (catMeta?.sampleItems || []).map((sample, idx) => ({
            id: `eq-${category}-${Date.now()}-${idx}`,
            assetCode: sample.assetCode,
            description: sample.description,
            locationOrArea: 'Site / Active Work Zone',
            frequency: sample.frequency,
            lastInspectionDate: '',
            nextDueOrExpiryDate: '',
            responsiblePerson: '',
            certificateRef: '',
            status: 'PENDING' as const
          }))
        }
      ];
    });
  };

  const handleSyncToScope = () => {
    onChange(prev =>
      EQUIPMENT_REGISTER_CATALOG.map(cat => {
        const existing = prev.find(s => s.category === cat.category);
        const shouldEnable = suggestedSet.has(cat.category);
        if (existing) {
          const items =
            shouldEnable && existing.items.length === 0
              ? cat.sampleItems.map((sample, idx) => ({
                  id: `eq-${cat.category}-${Date.now()}-${idx}`,
                  assetCode: sample.assetCode,
                  description: sample.description,
                  locationOrArea: 'Site / Active Work Zone',
                  frequency: sample.frequency,
                  lastInspectionDate: '',
                  nextDueOrExpiryDate: '',
                  responsiblePerson: '',
                  certificateRef: '',
                  status: 'PENDING' as const
                }))
              : existing.items;
          return { ...existing, enabled: shouldEnable, items };
        }
        return {
          category: cat.category,
          enabled: shouldEnable,
          items: shouldEnable
            ? cat.sampleItems.map((sample, idx) => ({
                id: `eq-${cat.category}-${Date.now()}-${idx}`,
                assetCode: sample.assetCode,
                description: sample.description,
                locationOrArea: 'Site / Active Work Zone',
                frequency: sample.frequency,
                lastInspectionDate: '',
                nextDueOrExpiryDate: '',
                responsiblePerson: '',
                certificateRef: '',
                status: 'PENDING' as const
              }))
            : []
        };
      })
    );
  };

  const handleAddItem = (category: EquipmentRegisterCategory) => {
    const catMeta = EQUIPMENT_REGISTER_CATALOG.find(c => c.category === category);
    const prefix = category.slice(0, 3).toUpperCase();
    onChange(prev =>
      prev.map(s => {
        if (s.category !== category) return s;
        const nextNum = String(s.items.length + 1).padStart(3, '0');
        const newEntry: EquipmentRegisterEntry = {
          id: `eq-${category}-${Date.now()}`,
          assetCode: `${prefix}-${nextNum}`,
          description: '',
          locationOrArea: 'Site / Active Work Zone',
          frequency: catMeta?.defaultFrequency || 'MONTHLY',
          lastInspectionDate: '',
          nextDueOrExpiryDate: '',
          responsiblePerson: '',
          certificateRef: '',
          status: 'PENDING'
        };
        return { ...s, items: [...s.items, newEntry] };
      })
    );
  };

  const handleUpdateItem = (
    category: EquipmentRegisterCategory,
    itemId: string,
    patch: Partial<EquipmentRegisterEntry>
  ) => {
    onChange(prev =>
      prev.map(s => {
        if (s.category !== category) return s;
        return {
          ...s,
          items: s.items.map(it => {
            if (it.id !== itemId) return it;
            const merged = { ...it, ...patch };
            return { ...merged, status: computeEquipmentItemStatus(merged) };
          })
        };
      })
    );
  };

  const handleDeleteItem = (category: EquipmentRegisterCategory, itemId: string) => {
    onChange(prev =>
      prev.map(s => (s.category === category ? { ...s, items: s.items.filter(it => it.id !== itemId) } : s))
    );
  };

  const enabledSlots = EQUIPMENT_REGISTER_CATALOG.filter(c => getSlot(c.category).enabled);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div>
          <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono text-amber-400 flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5" />
            <span>Optional Plant, Equipment &amp; Inspection Register Hooks</span>
          </h4>
          <p className="text-[11px] text-slate-400">
            Enable registers matching your scope. Each enabled slot renders as a dedicated printable register page with inspection frequencies in the statutory binder.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSyncToScope}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-white cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
          <span>Auto-Match to Selected Trades</span>
        </button>
      </div>

      {/* Category Toggle Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {EQUIPMENT_REGISTER_CATALOG.map(cat => {
          const slot = getSlot(cat.category);
          const isSuggested = suggestedSet.has(cat.category);
          const regRef = getEquipmentCategoryRef(cat, regime);
          return (
            <button
              key={cat.category}
              type="button"
              onClick={() => handleToggleSlot(cat.category)}
              className={`text-left p-3 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-2 ${
                slot.enabled
                  ? 'bg-slate-950 border-emerald-500/60 ring-1 ring-emerald-500/20'
                  : 'bg-slate-950/50 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{cat.shortLabel}</span>
                  <span
                    className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded ${
                      slot.enabled
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : isSuggested
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {slot.enabled ? `Active (${slot.items.length})` : isSuggested ? 'Recommended' : 'Optional'}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-400">{regRef}</div>
                <p className="text-[11px] text-slate-400 leading-snug">{cat.description}</p>
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-300 pt-1.5 border-t border-slate-800/80">
                <span className="flex items-center gap-1">
                  <CalendarClock className="w-3 h-3 text-slate-400" />
                  Default: {INSPECTION_FREQUENCY_LABELS[cat.defaultFrequency]}
                </span>
                {slot.enabled && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Register Editors */}
      <div className="space-y-3">
        {enabledSlots.map(cat => {
          const slot = getSlot(cat.category);
          const regRef = getEquipmentCategoryRef(cat, regime);
          return (
            <div key={cat.category} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                <div>
                  <div className="text-xs font-bold text-white">{cat.title}</div>
                  <div className="text-[10px] font-mono text-slate-400">{regRef}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddItem(cat.category)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-white cursor-pointer shrink-0 self-start sm:self-center"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Add Item</span>
                </button>
              </div>

              <div className="space-y-2">
                {slot.items.map(item => {
                  const status = computeEquipmentItemStatus(item);
                  return (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={item.assetCode}
                          onChange={(e) => handleUpdateItem(cat.category, item.id, { assetCode: e.target.value })}
                          placeholder="Asset ID"
                          className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] font-mono text-white"
                        />
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => handleUpdateItem(cat.category, item.id, { description: e.target.value })}
                          placeholder="Equipment / item description"
                          className="sm:col-span-5 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] text-white"
                        />
                        <select
                          value={item.frequency}
                          onChange={(e) =>
                            handleUpdateItem(cat.category, item.id, {
                              frequency: e.target.value as InspectionFrequency
                            })
                          }
                          aria-label="Inspection frequency"
                          className="sm:col-span-3 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] font-mono text-white"
                        >
                          {FREQUENCIES.map(freq => (
                            <option key={freq} value={freq}>
                              {INSPECTION_FREQUENCY_LABELS[freq]}
                            </option>
                          ))}
                        </select>
                        <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                          <span
                            className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                              status === 'VALID'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : status === 'DUE_SOON'
                                ? 'bg-amber-500/15 text-amber-300'
                                : status === 'OVERDUE'
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {status.replace('_', ' ')}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(cat.category, item.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                            title="Remove equipment row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[10px]">
                        <div>
                          <label className="block font-mono text-slate-400 mb-0.5">Inspector / Responsible</label>
                          <input
                            type="text"
                            value={item.responsiblePerson}
                            onChange={(e) => handleUpdateItem(cat.category, item.id, { responsiblePerson: e.target.value })}
                            placeholder="Name"
                            className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] text-white"
                          />
                        </div>
                        <div>
                          <label className="block font-mono text-slate-400 mb-0.5">Last Inspected</label>
                          <input
                            type="date"
                            value={item.lastInspectionDate}
                            onChange={(e) => handleUpdateItem(cat.category, item.id, { lastInspectionDate: e.target.value })}
                            className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] font-mono text-white"
                          />
                        </div>
                        <div>
                          <label className="block font-mono text-slate-400 mb-0.5">Next Due / Expiry</label>
                          <input
                            type="date"
                            value={item.nextDueOrExpiryDate}
                            onChange={(e) => handleUpdateItem(cat.category, item.id, { nextDueOrExpiryDate: e.target.value })}
                            className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] font-mono text-white"
                          />
                        </div>
                        <div>
                          <label className="block font-mono text-slate-400 mb-0.5">Cert / Tag Ref (Optional)</label>
                          <input
                            type="text"
                            value={item.certificateRef || ''}
                            onChange={(e) => handleUpdateItem(cat.category, item.id, { certificateRef: e.target.value })}
                            placeholder="e.g. LME-2026-04"
                            className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] font-mono text-white"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
                {slot.items.length === 0 && (
                  <div className="text-[11px] text-slate-400 italic py-2 text-center">
                    Blank register sheet will be printed with manual entry rows. Click "Add Item" to pre-fill equipment.
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {enabledSlots.length === 0 && (
          <div className="p-5 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-400">
            No optional equipment registers enabled. Toggle any slot above (e.g., Lifting, Mobile Plant, Electrical, Traffic/Roadworks) to include it in the statutory file.
          </div>
        )}
      </div>
    </div>
  );
};

export default EquipmentRegisterHooks;
