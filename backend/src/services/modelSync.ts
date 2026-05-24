import dotenv from 'dotenv';
import { supabase } from '../config/supabase.js';
import logger from '../config/logger.js';
import { ollamaService } from './ollama.js';

dotenv.config();

const OLLAMA_LOCAL_URL = process.env.OLLAMA_LOCAL_URL || 'http://localhost:11434';
const SYNC_THROTTLE_MS = parseInt(process.env.MODEL_SYNC_THROTTLE_MS || '30000', 10);

const lastSyncByEndpoint = new Map<string, number>();

export interface OllamaEndpointRow {
  id: string;
  name: string;
  base_url: string;
  is_local?: boolean;
  is_enabled?: boolean;
}

export async function ensureLocalEndpoint(): Promise<OllamaEndpointRow | null> {
  const { data: endpoint, error } = await supabase
    .from('ollama_endpoints')
    .upsert(
      {
        name: 'Local Ollama',
        base_url: OLLAMA_LOCAL_URL,
        is_local: true,
        is_enabled: true,
        health_status: 'healthy',
        last_health_check: new Date().toISOString(),
      },
      { onConflict: 'base_url', ignoreDuplicates: false }
    )
    .select()
    .single();

  if (error) {
    logger.warn(`Could not ensure local Ollama endpoint: ${error.message}`);
    return null;
  }

  return endpoint;
}

export async function syncEndpointModels(
  endpoint: OllamaEndpointRow,
  options?: { force?: boolean }
): Promise<number> {
  const now = Date.now();

  if (!options?.force) {
    const lastSync = lastSyncByEndpoint.get(endpoint.id);
    if (lastSync && now - lastSync < SYNC_THROTTLE_MS) {
      logger.info(`Skipping model sync for ${endpoint.name} (throttled)`);
      return 0;
    }
  }

  const isHealthy = await ollamaService.healthCheck(endpoint.base_url);
  if (!isHealthy) {
    logger.warn(`Ollama not reachable at ${endpoint.base_url}, skipping sync`);
    return 0;
  }

  ollamaService.clearCache(endpoint.base_url);

  const ollamaModels = await ollamaService.fetchModels(endpoint.base_url);
  logger.info(`Syncing ${ollamaModels.length} model(s) from ${endpoint.base_url}`);

  const modelsToInsert = ollamaModels.map((m) => ({
    endpoint_id: endpoint.id,
    name: m.name,
    model_id: m.model || m.name,
    size: m.size,
    digest: m.digest,
    modified_at: m.modified_at,
    is_enabled: true,
  }));

  const { error: syncError } = await supabase.from('models').upsert(modelsToInsert, {
    onConflict: 'endpoint_id,model_id',
    ignoreDuplicates: false,
  });

  if (syncError) {
    throw new Error(`Failed to sync models: ${syncError.message}`);
  }

  const ollamaModelIds = new Set(ollamaModels.map((m) => m.model || m.name));
  const { data: dbModels } = await supabase
    .from('models')
    .select('id, model_id')
    .eq('endpoint_id', endpoint.id);

  if (dbModels) {
    const staleModels = dbModels.filter((m) => !ollamaModelIds.has(m.model_id));
    if (staleModels.length > 0) {
      await supabase
        .from('models')
        .update({ is_enabled: false })
        .in(
          'id',
          staleModels.map((m) => m.id)
        );
      logger.info(`Disabled ${staleModels.length} stale model(s) for ${endpoint.name}`);
    }
  }

  lastSyncByEndpoint.set(endpoint.id, now);
  return ollamaModels.length;
}

export async function syncLocalEndpoints(options?: { force?: boolean }): Promise<void> {
  await ensureLocalEndpoint();

  const { data: endpoints, error } = await supabase
    .from('ollama_endpoints')
    .select('*')
    .eq('is_enabled', true)
    .eq('is_local', true);

  if (error) {
    throw new Error(`Failed to fetch local endpoints: ${error.message}`);
  }

  for (const endpoint of endpoints || []) {
    try {
      await syncEndpointModels(endpoint, options);
    } catch (err) {
      logger.error(
        `Model sync failed for ${endpoint.base_url}:`,
        err instanceof Error ? err.message : err
      );
    }
  }
}
