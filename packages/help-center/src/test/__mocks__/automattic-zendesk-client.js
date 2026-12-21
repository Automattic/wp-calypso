// Minimal stub for @automattic/zendesk-client.
// The real package imports @automattic/agenttic-ui which is not present in
// this workspace, causing Jest to fail with "Cannot find module".
module.exports = {
	ZENDESK_CUSTOM_FIELD_PRODUCT: 25254766,
	// Production, not Zendesk staging.
	isTestModeEnvironment: () => false,
};
