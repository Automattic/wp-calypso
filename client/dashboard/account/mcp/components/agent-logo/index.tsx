import { useState } from 'react';
import type { ConnectAgent } from '../../utils/connect-agents';

import './style.scss';

/**
 * An AI agent's logo on a white badge, or its initial when the logo fails to load.
 */
export default function AgentLogo( { agent }: { agent: Pick< ConnectAgent, 'name' | 'logo' > } ) {
	const [ isBroken, setIsBroken ] = useState( false );

	return (
		<span className="mcp-agent-logo" aria-hidden="true">
			{ isBroken ? (
				agent.name[ 0 ]
			) : (
				<img src={ agent.logo } alt="" onError={ () => setIsBroken( true ) } />
			) }
		</span>
	);
}
