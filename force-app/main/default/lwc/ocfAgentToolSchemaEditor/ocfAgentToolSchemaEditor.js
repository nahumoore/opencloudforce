import { LightningElement, api, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getToolSchema from '@salesforce/apex/OCF_AgentController.getToolSchema';
import saveToolSchema from '@salesforce/apex/OCF_AgentController.saveToolSchema';

const TYPE_OPTIONS = [
    { label: 'String', value: 'string' },
    { label: 'Integer', value: 'integer' },
    { label: 'Number', value: 'number' },
    { label: 'Boolean', value: 'boolean' },
    { label: 'Array', value: 'array' },
    { label: 'Object', value: 'object' },
];

const BOOLEAN_OPTIONS = [
    { label: '(none)', value: '' },
    { label: 'true', value: 'true' },
    { label: 'false', value: 'false' },
];

const TYPES_WITH_EXTRAS = new Set(['integer', 'number', 'array', 'string', 'boolean']);

export default class AgentToolSchemaEditor extends LightningElement {
    @api recordId;
    /** 'input' -> OCF_Parameters_Schema__c | 'output' -> OCF_Return_Schema__c */
    @api schemaType = 'input';

    @track properties = [];
    @track mode = 'visual';
    @track rawJson = '';
    @track rawJsonError = null;
    @track isLoading = true;
    @track isSaving = false;

    _nextId = 1;
    _savedSchema = '';

    // ─── Getters ─────────────────────────────────────────────────────────────

    get fieldName() {
        return this.schemaType === 'input' ? 'OCF_Parameters_Schema__c' : 'OCF_Return_Schema__c';
    }

    get cardTitle() {
        return this.schemaType === 'input'
            ? 'Input Schema (OCF_Parameters_Schema__c)'
            : 'Output Schema (OCF_Return_Schema__c)';
    }

    get modeDescription() {
        return this.schemaType === 'input'
            ? 'Define the parameters this tool expects from the LLM.'
            : 'Define the structure of the data this tool returns.';
    }

    get isVisualMode() { return this.mode === 'visual'; }
    get isRawMode()    { return this.mode === 'raw'; }

    get visualVariant() { return this.mode === 'visual' ? 'brand' : 'neutral'; }
    get rawVariant()    { return this.mode === 'raw'    ? 'brand' : 'neutral'; }

    get typeOptions()    { return TYPE_OPTIONS; }
    get booleanOptions() { return BOOLEAN_OPTIONS; }

    get hasProperties() { return this.properties.length > 0; }

    get schemaJson() {
        return JSON.stringify(this._buildSchema(), null, 2);
    }

    // ─── Lifecycle ────────────────────────────────────────────────────────────

    connectedCallback() {
        this._loadSchema();
    }

    // ─── Data loading ─────────────────────────────────────────────────────────

    async _loadSchema() {
        if (!this.recordId) {
            this.isLoading = false;
            return;
        }
        try {
            const schema = await getToolSchema({ toolId: this.recordId, fieldName: this.fieldName });
            this._savedSchema = schema || '';
            this.rawJson = this._savedSchema;

            if (this._savedSchema) {
                try {
                    const parsed = JSON.parse(this._savedSchema);
                    this.properties = this._schemaToProperties(parsed);
                } catch (_e) {
                    // Invalid JSON stored → open raw mode so user can fix it
                    this.mode = 'raw';
                }
            }
        } catch (e) {
            this._showToast('Error', 'Failed to load schema: ' + (e.body?.message || e.message), 'error');
        } finally {
            this.isLoading = false;
        }
    }

    // ─── Schema ↔ property array conversion ──────────────────────────────────

    _schemaToProperties(schema) {
        if (!schema || !schema.properties) return [];

        const required = new Set(schema.required || []);
        const result = [];

        for (const [name, def] of Object.entries(schema.properties)) {
            const type = def.type || 'string';
            result.push(this._makeProp({
                name,
                type,
                description: def.description || '',
                required: required.has(name),
                default: def.default !== undefined ? String(def.default) : '',
                minimum: def.minimum !== undefined ? String(def.minimum) : '',
                maximum: def.maximum !== undefined ? String(def.maximum) : '',
                itemsType: (def.items && def.items.type) ? def.items.type : 'string',
            }));
        }
        return result;
    }

    _makeProp(partial) {
        const type = partial.type || 'string';
        return {
            id: this._nextId++,
            name: partial.name || '',
            type,
            description: partial.description || '',
            required: partial.required || false,
            default: partial.default !== undefined ? partial.default : '',
            minimum: partial.minimum !== undefined ? partial.minimum : '',
            maximum: partial.maximum !== undefined ? partial.maximum : '',
            itemsType: partial.itemsType || 'string',
            // computed flags
            isString:     type === 'string',
            isInteger:    type === 'integer',
            isNumber:     type === 'number',
            isBoolean:    type === 'boolean',
            isArray:      type === 'array',
            isNumericType: type === 'integer' || type === 'number',
            hasExtras:    TYPES_WITH_EXTRAS.has(type),
        };
    }

    _buildSchema() {
        const properties = {};
        const required = [];

        for (const prop of this.properties) {
            if (!prop.name) continue;

            const def = { type: prop.type };
            if (prop.description) def.description = prop.description;

            if (prop.isNumericType) {
                if (prop.default  !== '' && prop.default  != null) def.default  = Number(prop.default);
                if (prop.minimum  !== '' && prop.minimum  != null) def.minimum  = Number(prop.minimum);
                if (prop.maximum  !== '' && prop.maximum  != null) def.maximum  = Number(prop.maximum);
            } else if (prop.isBoolean) {
                if (prop.default !== '' && prop.default != null) def.default = prop.default === 'true';
            } else if (prop.isArray) {
                def.items = { type: prop.itemsType || 'string' };
                if (prop.description) def.description = prop.description;
            } else if (prop.isString) {
                if (prop.default !== '' && prop.default != null) def.default = prop.default;
            }

            properties[prop.name] = def;
            if (prop.required) required.push(prop.name);
        }

        const schema = { type: 'object', properties };
        if (required.length > 0) schema.required = required;
        return schema;
    }

    // ─── Mode switching ───────────────────────────────────────────────────────

    handleSwitchToVisual() {
        if (this.mode === 'raw') {
            try {
                const parsed = JSON.parse(this.rawJson);
                this.properties = this._schemaToProperties(parsed);
                this.rawJsonError = null;
                this.mode = 'visual';
            } catch (_e) {
                this.rawJsonError = 'Cannot switch: JSON is not valid. Fix the syntax first.';
            }
        }
    }

    handleSwitchToRaw() {
        if (this.mode === 'visual') {
            this.rawJson = this.schemaJson;
            this.rawJsonError = null;
            this.mode = 'raw';
        }
    }

    // ─── Property management ──────────────────────────────────────────────────

    handleAddProperty() {
        this.properties = [...this.properties, this._makeProp({ type: 'string' })];
    }

    handleDeleteProperty(event) {
        const id = Number(event.currentTarget.dataset.id);
        this.properties = this.properties.filter(p => p.id !== id);
    }

    handlePropertyChange(event) {
        const id    = Number(event.currentTarget.dataset.id);
        const field = event.currentTarget.dataset.field;
        const value = event.target.type === 'checkbox'
            ? event.target.checked
            : event.target.value;

        this.properties = this.properties.map(p => {
            if (p.id !== id) return p;
            const updated = { ...p, [field]: value };
            if (field === 'type') {
                // Recompute type flags
                return this._makeProp(updated);
            }
            return updated;
        });
    }

    // ─── Raw JSON ─────────────────────────────────────────────────────────────

    handleRawJsonChange(event) {
        this.rawJson = event.target.value;
        // Live validation
        try {
            JSON.parse(this.rawJson);
            this.rawJsonError = null;
        } catch (e) {
            this.rawJsonError = 'Invalid JSON: ' + e.message;
        }
    }

    // ─── Clipboard ────────────────────────────────────────────────────────────

    handleCopyJson() {
        navigator.clipboard.writeText(this.schemaJson).then(() => {
            this._showToast('Copied', 'JSON schema copied to clipboard.', 'success');
        }).catch(() => {
            this._showToast('Copy failed', 'Could not copy to clipboard.', 'warning');
        });
    }

    // ─── Save ─────────────────────────────────────────────────────────────────

    async handleSave() {
        const jsonToSave = this.mode === 'visual' ? this.schemaJson : this.rawJson;

        // Validate JSON before saving
        try {
            JSON.parse(jsonToSave);
        } catch (e) {
            this._showToast('Invalid JSON', 'Please fix the JSON before saving: ' + e.message, 'error');
            return;
        }

        this.isSaving = true;
        try {
            await saveToolSchema({
                toolId: this.recordId,
                fieldName: this.fieldName,
                schemaJson: jsonToSave,
            });
            this._savedSchema = jsonToSave;
            this._showToast('Saved', 'Schema saved successfully.', 'success');
        } catch (e) {
            this._showToast('Error', 'Failed to save: ' + (e.body?.message || e.message), 'error');
        } finally {
            this.isSaving = false;
        }
    }

    // ─── Helpers ──────────────────────────────────────────────────────────────

    _showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }
}
