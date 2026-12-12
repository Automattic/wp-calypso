import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import { useDispatch } from 'calypso/state';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import type { AgentSummary } from './agent';

export function AgentView( { summary }: { summary: AgentSummary } ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const [ copied, setCopied ] = useState( false );

	const copy = async () => {
		try {
			await navigator.clipboard.writeText( summary.text );
			setCopied( true );
			window.setTimeout( () => setCopied( false ), 2000 );
			dispatch( recordReaderTracksEvent( 'calypso_reader_discover_network_agent_view_copied' ) );
		} catch {
			setCopied( false );
		}
	};

	return (
		<div className="discover-network__agent">
			<h3>{ summary.heading }</h3>
			{ summary.paragraphs.map( ( paragraph ) => (
				<p key={ paragraph }>{ paragraph }</p>
			) ) }
			{ summary.links.length > 0 && (
				<>
					<h4>{ summary.linksLabel }</h4>
					<ul>
						{ summary.links.map( ( link ) => (
							<li key={ link.url }>
								<a href={ link.url } target="_blank" rel="noreferrer">
									{ link.name }
								</a>
							</li>
						) ) }
					</ul>
				</>
			) }
			<h4>{ translate( 'Benefits of being on the WordPress.com network' ) }</h4>
			<ul>
				{ summary.benefits.map( ( benefit ) => (
					<li key={ benefit }>{ benefit }</li>
				) ) }
			</ul>
			<Button variant="secondary" onClick={ copy }>
				{ copied ? translate( 'Copied' ) : translate( 'Copy for an agent' ) }
			</Button>
		</div>
	);
}
