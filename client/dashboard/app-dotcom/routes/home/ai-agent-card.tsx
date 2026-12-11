import { isEnabled } from '@automattic/calypso-config';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Card, CardBody } from '../../../components/card';
import RouterLinkButton from '../../../components/router-link-button';

import './ai-agent-card.scss';

const BENEFITS = () => [
	__( 'Get answers where you work so you’re unstuck faster' ),
	__( 'Update your site design with less effort' ),
	__( 'Draft and revise content in one place' ),
	__( 'Create images without leaving WordPress' ),
];

/**
 * Home's feature spot for connecting an AI agent. It says what you can do, how setup goes, and who
 * stays in control, then sends you to the site's AI tools settings. Shown with the MCP settings.
 */
export function AiAgentCard( { siteSlug }: { siteSlug?: string } ) {
	if ( ! isEnabled( 'mcp-settings' ) ) {
		return null;
	}

	return (
		<Card className="dashboard-home-agent">
			<CardBody>
				<VStack spacing={ 5 }>
					<span className="dashboard-home-agent__eyebrow">{ __( 'AI agent' ) }</span>
					<h2 className="dashboard-home-agent__title">
						{ __( 'Let your AI agent work on your sites' ) }
					</h2>
					<p className="dashboard-home-agent__summary">
						{ __(
							'Connect the AI agent you already use. It can read your sites and make changes you allow, from your own chat.'
						) }
					</p>
					<ul className="dashboard-home-agent__benefits">
						{ BENEFITS().map( ( benefit ) => (
							<li key={ benefit }>
								<svg viewBox="0 0 16 16" aria-hidden="true">
									<path d="M3.5 8.5 6.75 11.5 12.5 5" />
								</svg>
								{ benefit }
							</li>
						) ) }
					</ul>
					<div className="dashboard-home-agent__terminal" aria-hidden="true">
						<div className="dashboard-home-agent__terminal-bar">{ __( 'Your AI agent' ) }</div>
						<pre className="dashboard-home-agent__terminal-body">
							<span className="dashboard-home-agent__terminal-prompt">&gt; </span>
							{ __( 'Update my homepage headline and draft a post about our new menu' ) }
							{ '\n\n' }
							<span className="dashboard-home-agent__terminal-ok">✓ </span>
							{ __( 'Homepage headline updated' ) }
							{ '\n' }
							<span className="dashboard-home-agent__terminal-ok">✓ </span>
							{ __( 'Draft “Our new menu” saved in Posts' ) }
						</pre>
					</div>
					{ siteSlug ? (
						<RouterLinkButton
							variant="primary"
							className="dashboard-home-agent__cta"
							to="/sites/$siteSlug/settings/ai-tools"
							params={ { siteSlug } }
						>
							{ __( 'Connect' ) }
						</RouterLinkButton>
					) : (
						<RouterLinkButton variant="primary" className="dashboard-home-agent__cta" to="/sites">
							{ __( 'Choose' ) }
						</RouterLinkButton>
					) }
				</VStack>
			</CardBody>
		</Card>
	);
}
