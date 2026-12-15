import { getConnectAgents } from '../../utils/connect-agents';
import AgentLogo from '../agent-logo';

import './style.scss';

const STACKED_AGENTS = [ 'chatgpt', 'claude', 'cursor' ];

/**
 * The logos of three AI agents that connect to WordPress.com, overlapping in a row.
 */
export default function AgentLogoStack() {
	return (
		<span className="mcp-agent-logo-stack" aria-hidden="true">
			{ getConnectAgents()
				.filter( ( agent ) => STACKED_AGENTS.includes( agent.key ) )
				.map( ( agent ) => (
					<AgentLogo key={ agent.key } agent={ agent } />
				) ) }
		</span>
	);
}
