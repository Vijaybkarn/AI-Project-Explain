import express from 'express';
import { supabase } from '../config/supabase.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import logger from '../config/logger.js';
import { syncEndpointModels, syncLocalEndpoints } from '../services/modelSync.js';
const router = express.Router();
router.get('/', authenticate, async (req, res) => {
    try {
        logger.info('📥 Models API: Request received');
        logger.info(`📥 Models API: User ID: ${req.user?.id}, Email: ${req.user?.email}`);
        const forceRefresh = req.query.refresh === '1' ||
            req.query.refresh === 'true' ||
            req.query.sync === '1';
        try {
            await syncLocalEndpoints({ force: forceRefresh });
        }
        catch (syncError) {
            logger.warn('Models API: Live Ollama sync failed, returning cached DB models:', syncError instanceof Error ? syncError.message : syncError);
        }
        const { data: models, error } = await supabase
            .from('models')
            .select(`
        *,
        ollama_endpoints (
          id,
          name,
          base_url,
          is_local
        )
      `)
            .eq('is_enabled', true)
            .order('name');
        if (error) {
            logger.error('❌ Models API: Database error:', error);
            throw error;
        }
        logger.info(`✅ Models API: Found ${models?.length || 0} enabled model(s)`);
        if (models && models.length > 0) {
            models.forEach((m, i) => {
                logger.info(`   ${i + 1}. ${m.name} (${m.model_id}) - Endpoint: ${m.ollama_endpoints?.name || 'Unknown'}`);
            });
        }
        else {
            logger.warn('⚠️  Models API: No enabled models found in database');
            logger.warn('   Possible causes:');
            logger.warn('   1. Models haven\'t been synced yet');
            logger.warn('   2. All models are disabled (is_enabled = false)');
            logger.warn('   3. No endpoint is configured');
        }
        res.json(models || []);
    }
    catch (error) {
        logger.error('❌ Models API: Error fetching models:', error);
        logger.error('   Error details:', error instanceof Error ? error.message : String(error));
        res.status(500).json({ error: 'Failed to fetch models' });
    }
});
router.get('/:id', authenticate, async (req, res) => {
    try {
        const { data: model, error } = await supabase
            .from('models')
            .select(`
        *,
        ollama_endpoints (
          id,
          name,
          base_url,
          is_local
        )
      `)
            .eq('id', req.params.id)
            .single();
        if (error)
            throw error;
        if (!model)
            return res.status(404).json({ error: 'Model not found' });
        res.json(model);
    }
    catch (error) {
        logger.error('Error fetching model:', error);
        res.status(500).json({ error: 'Failed to fetch model' });
    }
});
router.post('/', authenticate, requireAdmin, async (req, res) => {
    try {
        const { endpoint_id, name, model_id, parameters } = req.body;
        const { data: model, error } = await supabase
            .from('models')
            .insert({
            endpoint_id,
            name,
            model_id,
            parameters: parameters || {},
            is_enabled: true
        })
            .select()
            .single();
        if (error)
            throw error;
        await supabase.from('audit_logs').insert({
            user_id: req.user.id,
            action: 'model_created',
            resource_type: 'model',
            resource_id: model.id,
            details: { name, model_id }
        });
        res.status(201).json(model);
    }
    catch (error) {
        logger.error('Error creating model:', error);
        res.status(500).json({ error: 'Failed to create model' });
    }
});
router.patch('/:id', authenticate, requireAdmin, async (req, res) => {
    try {
        const updates = req.body;
        const { data: model, error } = await supabase
            .from('models')
            .update(updates)
            .eq('id', req.params.id)
            .select()
            .single();
        if (error)
            throw error;
        await supabase.from('audit_logs').insert({
            user_id: req.user.id,
            action: 'model_updated',
            resource_type: 'model',
            resource_id: req.params.id,
            details: updates
        });
        res.json(model);
    }
    catch (error) {
        logger.error('Error updating model:', error);
        res.status(500).json({ error: 'Failed to update model' });
    }
});
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
    try {
        const { error } = await supabase
            .from('models')
            .delete()
            .eq('id', req.params.id);
        if (error)
            throw error;
        await supabase.from('audit_logs').insert({
            user_id: req.user.id,
            action: 'model_deleted',
            resource_type: 'model',
            resource_id: req.params.id
        });
        res.status(204).send();
    }
    catch (error) {
        logger.error('Error deleting model:', error);
        res.status(500).json({ error: 'Failed to delete model' });
    }
});
router.post('/sync/:endpointId', authenticate, requireAdmin, async (req, res) => {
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
        const count = await syncEndpointModels(endpoint, { force: true });
        const { data: syncedModels, error: modelsError } = await supabase
            .from('models')
            .select('*')
            .eq('endpoint_id', endpointId)
            .eq('is_enabled', true);
        if (modelsError)
            throw modelsError;
        await supabase.from('audit_logs').insert({
            user_id: req.user.id,
            action: 'models_synced',
            resource_type: 'endpoint',
            resource_id: endpointId,
            details: { count }
        });
        res.json({ message: 'Models synced successfully', models: syncedModels });
    }
    catch (error) {
        logger.error('Error syncing models:', error);
        res.status(500).json({ error: 'Failed to sync models' });
    }
});
export default router;
//# sourceMappingURL=models.js.map