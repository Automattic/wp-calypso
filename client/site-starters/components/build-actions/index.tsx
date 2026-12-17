import { Button, VisuallyHidden } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, moreVertical, wordpress } from '@wordpress/icons';
import { AI_TOOLS, getStudioUrl, type AiTool } from 'calypso/site-starters/lib/ai-tools';

import './style.scss';

const loadOtherAiModal = () =>
	import(
		/* webpackChunkName: "async-load-calypso-site-starters-components-build-actions-other-ai-modal" */
		'./other-ai-modal'
	);
type OtherAiModule = Awaited< ReturnType< typeof loadOtherAiModal > >;

// Claude first, as in the design.
const EDIT_TOOLS = [ ...AI_TOOLS ].reverse();

type StudioButtonProps = {
	/** What WordPress Studio builds from. */
	prompt: string;
	className?: string;
	onClick?: () => void;
};

/**
 * Start with this design: opens WordPress Studio, which builds the site from the prompt.
 */
export function StudioButton( { prompt, className, onClick }: StudioButtonProps ) {
	return (
		<Button
			__next40pxDefaultSize
			className={ className }
			variant="primary"
			href={ getStudioUrl( prompt ) }
			onClick={ onClick }
		>
			<Icon icon={ wordpress } size={ 22 } />
			{ __( 'Start with this design' ) }
		</Button>
	);
}

type BuildActionsProps = {
	/** What WordPress Studio builds from. */
	studioPrompt: string;
	/** What an AI app starts with. Other apps get the prompt for no tool in particular. */
	getAgentPrompt: ( tool?: AiTool ) => string;
	onStudioClick?: () => void;
	onAgentClick?: ( tool: string ) => void;
	onCopyClick?: () => void;
	onMoreClick?: () => void;
};

/**
 * Start in WordPress Studio, or take the design to an AI app.
 */
export function BuildActions( {
	studioPrompt,
	getAgentPrompt,
	onStudioClick,
	onAgentClick,
	onCopyClick,
	onMoreClick,
}: BuildActionsProps ) {
	const [ otherAi, setOtherAi ] = useState< OtherAiModule | null >( null );

	return (
		<div className="site-starter-build-actions">
			<StudioButton
				className="site-starter-build-actions__studio"
				prompt={ studioPrompt }
				onClick={ onStudioClick }
			/>
			<div className="site-starter-build-actions__agents">
				{ EDIT_TOOLS.map( ( tool ) => (
					<Button
						__next40pxDefaultSize
						key={ tool.key }
						className="site-starter-build-actions__agent"
						variant="secondary"
						href={ tool.getUrl( getAgentPrompt( tool ) ) }
						target="_blank"
						rel="noopener noreferrer"
						onClick={ () => onAgentClick?.( tool.key ) }
					>
						<img src={ tool.logo } alt="" width={ 20 } height={ 20 } />
						{ sprintf(
							/* translators: %s: an AI app's name, Claude or ChatGPT. */
							__( 'Edit with %s' ),
							tool.name
						) }
						<VisuallyHidden>
							{
								/* translators: accessibility text */
								__( '(opens in a new tab)' )
							}
						</VisuallyHidden>
					</Button>
				) ) }
				<Button
					__next40pxDefaultSize
					className="site-starter-build-actions__more"
					variant="secondary"
					icon={ moreVertical }
					label={ __( 'Use another AI' ) }
					showTooltip
					aria-haspopup="dialog"
					onClick={ () => {
						onMoreClick?.();
						loadOtherAiModal().then( setOtherAi, () => {} );
					} }
				/>
			</div>
			{ otherAi && (
				<otherAi.OtherAiModal
					prompt={ getAgentPrompt() }
					onCopy={ onCopyClick }
					onClose={ () => setOtherAi( null ) }
				/>
			) }
		</div>
	);
}
