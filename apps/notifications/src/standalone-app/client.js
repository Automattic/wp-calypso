import { createClient as createProxyClient } from '../standalone/client';

// API Core imports this binding as calypso/lib/wp in the redesigned widget.
let client;
export { client as default };

export async function createClient() {
	client = await createProxyClient();
	return client;
}
