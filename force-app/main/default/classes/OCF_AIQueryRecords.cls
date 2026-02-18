/**
 * Agent Tool: Query Salesforce Records
 * Allows the AI agent to query records from any Salesforce object with dynamic SOQL
 */
public with sharing class OCF_AIQueryRecords implements OCF_AgentToolCallable {

    /**
     * Execute SOQL query based on provided parameters
     * @param parameters Map containing: objectType, fields, whereClause (optional), orderBy (optional), limitCount (optional)
     * @return List of records matching the query
     */
    public Object execute(Map<String, Object> parameters) {
        try {
            // Validate required parameters
            if (!parameters.containsKey('objectType') || String.isBlank((String)parameters.get('objectType'))) {
                throw new QueryException('Parameter "objectType" is required');
            }

            if (!parameters.containsKey('fields') || parameters.get('fields') == null) {
                throw new QueryException('Parameter "fields" is required');
            }

            // Extract parameters
            String objectType = (String) parameters.get('objectType');
            List<Object> fieldsObj = (List<Object>) parameters.get('fields');
            List<String> fields = new List<String>();
            for (Object field : fieldsObj) {
                fields.add((String) field);
            }

            String whereClause = parameters.containsKey('whereClause') ? (String) parameters.get('whereClause') : null;
            String orderBy = parameters.containsKey('orderBy') ? (String) parameters.get('orderBy') : null;
            Integer limitCount = parameters.containsKey('limitCount') ? (Integer) parameters.get('limitCount') : 10;

            // Build SOQL query
            String query = buildQuery(objectType, fields, whereClause, orderBy, limitCount);

            // Execute query
            List<SObject> records = Database.query(query);

            // Convert to simple map structure for JSON serialization
            List<Map<String, Object>> results = new List<Map<String, Object>>();
            for (SObject record : records) {
                Map<String, Object> recordMap = new Map<String, Object>();
                recordMap.put('Id', record.Id);

                for (String field : fields) {
                    recordMap.put(field, record.get(field));
                }

                results.add(recordMap);
            }

            return new QueryResult(true, results.size(), results);

        } catch (Exception e) {
            throw new QueryException('Query execution failed: ' + e.getMessage());
        }
    }

    /**
     * Build SOQL query string from parameters
     */
    private String buildQuery(String objectType, List<String> fields, String whereClause, String orderBy, Integer limitCount) {
        // Start with SELECT
        String query = 'SELECT Id';

        // Add fields (avoid duplicating Id)
        for (String field : fields) {
            if (field.toLowerCase() != 'id') {
                query += ', ' + String.escapeSingleQuotes(field);
            }
        }

        // Add FROM
        query += ' FROM ' + String.escapeSingleQuotes(objectType);

        // Add WHERE clause if provided
        if (!String.isBlank(whereClause)) {
            query += ' WHERE ' + whereClause;
        }

        // Add ORDER BY if provided
        if (!String.isBlank(orderBy)) {
            query += ' ORDER BY ' + orderBy;
        }

        // Add LIMIT
        if (limitCount != null && limitCount > 0) {
            // Cap at 100 for safety
            Integer finalLimit = Math.min(limitCount, 100);
            query += ' LIMIT ' + finalLimit;
        } else {
            query += ' LIMIT 10'; // Default limit
        }

        return query;
    }

    /**
     * Result wrapper class
     */
    public class QueryResult {
        public Boolean success;
        public Integer recordCount;
        public List<Map<String, Object>> records;

        public QueryResult(Boolean success, Integer recordCount, List<Map<String, Object>> records) {
            this.success = success;
            this.recordCount = recordCount;
            this.records = records;
        }
    }

    /**
     * Custom exception for query errors
     */
    public class QueryException extends Exception {}
}
