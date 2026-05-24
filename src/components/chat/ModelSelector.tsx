import { useCallback, useEffect, useRef, useState } from 'react';
import type { Model } from '../../types';
import { useApi } from '../../hooks/useApi';
import { ChevronDown, Bot } from 'lucide-react';

interface ModelSelectorProps {
  selectedModelId?: string;
  onModelSelect: (modelId: string) => void;
  disabled?: boolean;
}

const MODEL_REFRESH_INTERVAL_MS = 60_000;

export function ModelSelector({ selectedModelId, onModelSelect, disabled }: ModelSelectorProps) {
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const { apiRequest } = useApi();
  const onModelSelectRef = useRef(onModelSelect);
  const selectedModelIdRef = useRef(selectedModelId);
  const hasAutoSelectedRef = useRef(false);

  onModelSelectRef.current = onModelSelect;
  selectedModelIdRef.current = selectedModelId;

  const loadModels = useCallback(
    async (options?: { refresh?: boolean; showLoading?: boolean }) => {
      const showLoading = options?.showLoading ?? false;

      try {
        if (showLoading) {
          setLoading(true);
        }
        setError(null);

        const query = options?.refresh ? '?refresh=1' : '';
        const data = await apiRequest<Model[]>(`/api/models${query}`);

        setModels(data || []);

        if (
          data &&
          data.length > 0 &&
          !selectedModelIdRef.current &&
          !hasAutoSelectedRef.current
        ) {
          hasAutoSelectedRef.current = true;
          onModelSelectRef.current(data[0].id);
        } else if (
          data &&
          data.length > 0 &&
          selectedModelIdRef.current &&
          !data.some((m) => m.id === selectedModelIdRef.current)
        ) {
          onModelSelectRef.current(data[0].id);
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Failed to load models';
        setError(errorMessage);
      } finally {
        if (showLoading) {
          setLoading(false);
        }
      }
    },
    [apiRequest]
  );

  useEffect(() => {
    let cancelled = false;

    const initialLoad = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await apiRequest<Model[]>('/api/models?refresh=1');
        if (cancelled) return;

        setModels(data || []);

        if (data && data.length > 0 && !selectedModelIdRef.current) {
          hasAutoSelectedRef.current = true;
          onModelSelectRef.current(data[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load models');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    initialLoad();

    const intervalId = window.setInterval(() => {
      loadModels({ refresh: true });
    }, MODEL_REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [apiRequest, loadModels]);

  const handleToggleDropdown = () => {
    const willOpen = !open;
    setOpen(willOpen);
    if (willOpen) {
      loadModels({ refresh: true });
    }
  };

  const selectedModel = models.find((m) => m.id === selectedModelId);

  return (
    <div className="relative w-full flex items-center justify-center">
      <button
        onClick={handleToggleDropdown}
        disabled={disabled || loading || models.length === 0}
        className="px-3 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 border border-slate-300 dark:border-slate-600 rounded-lg flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all text-xs"
      >
        <Bot className="w-4 h-4 text-blue-500 dark:text-blue-400 flex-shrink-0" />
        <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[150px]">
          {loading ? 'Loading...' : error ? 'Error' : selectedModel?.name || 'Select model'}
        </span>
        <ChevronDown
          className={`w-3 h-3 text-slate-500 dark:text-slate-400 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && !loading && models.length > 0 && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-white dark:bg-slate-700 border-2 border-slate-200 dark:border-slate-600 rounded-xl shadow-2xl z-50 max-h-80 overflow-y-auto animate-fade-in min-w-[280px]">
            {models.map((model) => (
              <button
                key={model.id}
                onClick={() => {
                  onModelSelect(model.id);
                  setOpen(false);
                }}
                className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-600 transition-all border-b border-slate-100 dark:border-slate-600 last:border-b-0 ${
                  selectedModelId === model.id
                    ? 'bg-blue-50 dark:bg-blue-900/20 border-l-4 border-l-blue-500'
                    : ''
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {model.name}
                  </div>
                  {selectedModelId === model.id && (
                    <span className="text-xs bg-blue-500 text-white px-2 py-0.5 rounded-full">
                      Active
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {model.ollama_endpoints?.name} •{' '}
                  {model.size ? `${(model.size / 1_000_000_000).toFixed(1)}GB` : 'N/A'}
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {error && (
        <p className="text-sm text-red-500 dark:text-red-400 mt-2">{error}</p>
      )}
    </div>
  );
}
