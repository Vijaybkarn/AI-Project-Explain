import express from 'express';
import { supabase } from '../config/supabase.js';
import logger from '../config/logger.js';
import { syncEndpointModels } from '../services/modelSync.js';
const router = express.Router();
router.post('/sync-models/:endpointId', async (req, res) => {
    try {
        const { endpointId } = req.params;
        const { data: endpoint, error: endpointError } = await supabase
            .from('ollama_endpoints')
            .select('*')
            .eq('id', endpointId)
            .single();
        if (endpointError || !endpoint) {
            return res.status(404).json({ error: 'Endpoint not found' });
        }
        logger.info(`Syncing models from ${endpoint.base_url}`);
        const count = await syncEndpointModels(endpoint, { force: true });
        const { data: syncedModels, error: modelsError } = await supabase
            .from('models')
            .select('*')
            .eq('endpoint_id', endpointId)
            .eq('is_enabled', true);
        if (modelsError) {
            logger.error('Sync error:', modelsError);
            throw modelsError;
        }
        logger.info(`Successfully synced ${count} models`);
        res.json({
            message: 'Models synced successfully',
            count,
            models: syncedModels
        });
    }
    catch (error) {
        logger.error('Error syncing models:', error);
        res.status(500).json({
            error: 'Failed to sync models',
            details: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});
export default router;
//# sourceMappingURL=sync.js.map