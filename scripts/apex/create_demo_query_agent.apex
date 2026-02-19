// Anonymous Apex script: creates a realistic demo agent
// that answers questions by querying Salesforce data with OCF_AIQueryRecords.

String agentExternalId = 'demo_sales_ops_query_agent_v1';
String toolExternalId = 'demo_sales_ops_query_records_tool_v1';
String updateToolExternalId = 'demo_sales_ops_update_records_tool_v1';

OCF_Agent__c agent = new OCF_Agent__c();

agent.Name = 'Sales Ops Assistant';
agent.OCF_External_ID__c = agentExternalId;
agent.OCF_Description__c = 'Demo agent that answers Salesforce reporting questions using live record queries.';
agent.OCF_OpenRouter_Model__c = 'openrouter/free';
agent.OCF_Custom_Instructions__c =
    'You are a Salesforce Sales Operations assistant. ' +
    'Use the query_records tool whenever a user asks for factual data from Salesforce objects. ' +
    'Always return concise, structured answers with key numbers first, then short supporting details. ' +
    'If a request is ambiguous, ask one clarifying question before querying. ' +
    'Never invent records. If no data is found, explicitly say that. ';
agent.OCF_Enable_Tools__c = true;
agent.OCF_Is_Active__c = true;
agent.OCF_Temperature__c = 0.20;
agent.OCF_Top_P__c = 1.00;
agent.OCF_Max_Tokens__c = 900;
agent.OCF_Max_Conversation_Turns__c = 12;
agent.OCF_Frequency_Penalty__c = 0.00;
agent.OCF_Presence_Penalty__c = 0.00;

insert agent;

Map<String, Object> inputSchema = new Map<String, Object>{
    'type' => 'object',
    'description' => 'Inputs for querying Salesforce records with dynamic SOQL.',
    'properties' => new Map<String, Object>{
        'objectType' => new Map<String, Object>{
            'type' => 'string',
            'description' => 'Salesforce object API name, for example Account, Opportunity, or Case.'
        },
        'fields' => new Map<String, Object>{
            'type' => 'array',
            'description' => 'List of fields to include in SELECT.',
            'items' => new Map<String, Object>{ 'type' => 'string' },
            'minItems' => 1
        },
        'whereClause' => new Map<String, Object>{
            'type' => 'string',
            'description' => 'Optional WHERE clause without the WHERE keyword.'
        },
        'orderBy' => new Map<String, Object>{
            'type' => 'string',
            'description' => 'Optional ORDER BY clause without the ORDER BY keyword.'
        },
        'limitCount' => new Map<String, Object>{
            'type' => 'integer',
            'description' => 'Optional max rows to return. Allowed: 1-100.',
            'minimum' => 1,
            'maximum' => 100
        }
    },
    'required' => new List<String>{ 'objectType', 'fields' },
    'additionalProperties' => false
};

Map<String, Object> outputSchema = new Map<String, Object>{
    'type' => 'object',
    'description' => 'Result payload returned by OCF_AIQueryRecords.',
    'properties' => new Map<String, Object>{
        'success' => new Map<String, Object>{
            'type' => 'boolean',
            'description' => 'True when query execution succeeded.'
        },
        'recordCount' => new Map<String, Object>{
            'type' => 'integer',
            'description' => 'Number of returned records.'
        },
        'records' => new Map<String, Object>{
            'type' => 'array',
            'description' => 'Array of queried records; each item includes Id and requested fields.',
            'items' => new Map<String, Object>{
                'type' => 'object',
                'additionalProperties' => true
            }
        }
    },
    'required' => new List<String>{ 'success', 'recordCount', 'records' },
    'additionalProperties' => false
};

OCF_Agent_Tool__c tool = new OCF_Agent_Tool__c();
tool.Name = 'Query Salesforce Records';
tool.OCF_External_ID__c = toolExternalId;
tool.OCF_Agent__c = agent.Id;
tool.OCF_Tool_Name__c = 'query_records';
tool.OCF_Description__c =
    'Use this tool to read Salesforce records for analytics and operational questions. ' +
    'Good for counts, lists, and filtered lookups.';
tool.OCF_Action_Type__c = 'Apex';
tool.OCF_Action_Name__c = 'OCF_AIQueryRecords';
tool.OCF_Parameters_Schema__c = JSON.serializePretty(inputSchema);
tool.OCF_Return_Schema__c = JSON.serializePretty(outputSchema);
tool.OCF_Is_Active__c = true;
tool.OCF_Requires_Confirmation__c = false;
tool.OCF_Timeout_Seconds__c = 30;

insert tool;

Map<String, Object> updateInputSchema = new Map<String, Object>{
    'type' => 'object',
    'description' => 'Inputs for updating existing Salesforce records by explicit Id list.',
    'properties' => new Map<String, Object>{
        'objectType' => new Map<String, Object>{
            'type' => 'string',
            'description' => 'Salesforce object API name, for example Account, Opportunity, or Case.'
        },
        'recordIds' => new Map<String, Object>{
            'type' => 'array',
            'description' => 'List of record Ids to update. Maximum 10 per operation.',
            'items' => new Map<String, Object>{ 'type' => 'string' },
            'minItems' => 1,
            'maxItems' => 10
        },
        'fields' => new Map<String, Object>{
            'type' => 'object',
            'description' => 'Key/value pairs of field API names and their new values.',
            'additionalProperties' => true
        }
    },
    'required' => new List<String>{ 'objectType', 'recordIds', 'fields' },
    'additionalProperties' => false
};

Map<String, Object> updateOutputSchema = new Map<String, Object>{
    'type' => 'object',
    'description' => 'Result payload returned by OCF_AIUpdateRecords.',
    'properties' => new Map<String, Object>{
        'success' => new Map<String, Object>{
            'type' => 'boolean',
            'description' => 'True when the operation was attempted without a fatal error.'
        },
        'updatedCount' => new Map<String, Object>{
            'type' => 'integer',
            'description' => 'Number of records successfully updated.'
        },
        'failedCount' => new Map<String, Object>{
            'type' => 'integer',
            'description' => 'Number of records that failed to update.'
        },
        'results' => new Map<String, Object>{
            'type' => 'array',
            'description' => 'Per-record outcome. Each item includes id, success, and optional errors.',
            'items' => new Map<String, Object>{
                'type' => 'object',
                'additionalProperties' => true
            }
        }
    },
    'required' => new List<String>{ 'success', 'updatedCount', 'failedCount', 'results' },
    'additionalProperties' => false
};

OCF_Agent_Tool__c updateTool = new OCF_Agent_Tool__c();
updateTool.Name = 'Update Salesforce Records';
updateTool.OCF_External_ID__c = updateToolExternalId;
updateTool.OCF_Agent__c = agent.Id;
updateTool.OCF_Tool_Name__c = 'update_records';
updateTool.OCF_Description__c =
    'Use this tool to update field values on existing Salesforce records. ' +
    'Requires explicit record Ids; maximum 10 records per call. ' +
    'Only use when the user explicitly asks to change or update data.';
updateTool.OCF_Action_Type__c = 'Apex';
updateTool.OCF_Action_Name__c = 'OCF_AIUpdateRecords';
updateTool.OCF_Parameters_Schema__c = JSON.serializePretty(updateInputSchema);
updateTool.OCF_Return_Schema__c = JSON.serializePretty(updateOutputSchema);
updateTool.OCF_Is_Active__c = true;
updateTool.OCF_Requires_Confirmation__c = true;
updateTool.OCF_Timeout_Seconds__c = 30;

insert updateTool;

System.debug('Demo agent ready. Agent Id: ' + agent.Id);
System.debug('Demo query tool ready. Tool Id: ' + tool.Id);
System.debug('Demo update tool ready. Tool Id: ' + updateTool.Id);
