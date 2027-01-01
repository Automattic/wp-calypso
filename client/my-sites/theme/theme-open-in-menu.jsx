import { isAutomatticianQuery } from '@automattic/api-queries';
import { Button } from '@automattic/components';
import { useQuery } from '@tanstack/react-query';
import { speak } from '@wordpress/a11y';
import { useCopyToClipboard, useDebounce } from '@wordpress/compose';
import { check, chevronDown, copy, Icon } from '@wordpress/icons';
import { Menu } from '@wordpress/ui';
import { addQueryArgs } from '@wordpress/url';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import chatgptLogo from 'calypso/assets/images/icons/chatgpt-logo.svg';
import claudeLogo from 'calypso/assets/images/icons/claude-logo.svg';
import studioAppLogo from 'calypso/assets/images/icons/studio-app-logo.svg';

const studioOrigin = 'https://app.wordpress.studio';

function openStudio( event, href, name, prompt ) {
	if ( ! event.isTrusted || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ) {
		return;
	}
	const tab = window.open( href, '_blank' );
	if ( ! tab ) {
		return;
	}
	event.preventDefault();

	// Only the tab opened by this click can request automatic submission.
	const controller = new AbortController();
	const timeout = window.setTimeout( () => controller.abort(), 60000 );
	window.addEventListener(
		'message',
		( message ) => {
			if (
				message.source !== tab ||
				message.origin !== studioOrigin ||
				message.data !== 'wp-studio:ready'
			) {
				return;
			}
			controller.abort();
			window.clearTimeout( timeout );
			tab.postMessage( { type: 'wp-studio:build', name, prompt }, studioOrigin );
		},
		{ signal: controller.signal }
	);
}

export default function ThemeOpenInMenu( {
	inPreview = false,
	name,
	canonicalUrl,
	themeId,
	themeType,
	themeTier,
	recordTracksEvent,
} ) {
	const translate = useTranslate();
	const { data: isAutomattician } = useQuery( isAutomatticianQuery() );
	const url = canonicalUrl.split( '#' )[ 0 ];
	const prompt = translate(
		'Create a new private preview site on WordPress.com using the %(theme)s theme (%(url)s). Ask me what the site is for before you begin. Use the theme’s design and customize the content for my site. Share the preview link when it’s ready.',
		{
			args: { theme: name, url },
			comment:
				'Prompt for an AI assistant. %(theme)s is the theme name and %(url)s is its public WordPress.com theme page URL.',
		}
	);
	const themeProperties = {
		theme: themeId,
		theme_type: themeType,
		theme_tier: themeTier?.slug,
	};
	const assistants = [
		{
			id: 'chatgpt',
			logoSize: 18,
			name: 'ChatGPT',
			logo: chatgptLogo,
			href: addQueryArgs( 'https://chatgpt.com/', { q: prompt } ),
		},
		{
			id: 'claude',
			logoSize: 20,
			name: 'Claude',
			logo: claudeLogo,
			href: addQueryArgs( 'https://claude.ai/new', { q: prompt } ),
		},
	];
	if ( isAutomattician ) {
		// WordPress Studio recognizes the English activation request to extract the theme slug.
		const studioPrompt = `Activate the ${ name } theme (${ url }) on this new site. Then ask me what the site is for before customizing its content.`;
		assistants.push( {
			id: 'studio',
			logoSize: 16,
			name: 'WordPress Studio',
			logo: studioAppLogo,
			prompt: studioPrompt,
			href: addQueryArgs( studioOrigin + '/', {
				prompt: studioPrompt,
			} ),
		} );
	}
	const [ feedback, setFeedback ] = useState( null );
	const clearFeedback = useDebounce( setFeedback, 1600 );
	const showFeedback = ( success ) => {
		const label = success ? translate( 'Copied' ) : translate( 'Copy failed' );
		setFeedback( { success, label } );
		speak( label );
		clearFeedback( null );
	};
	const copyRef = useCopyToClipboard(
		prompt,
		() => showFeedback( true ),
		() => showFeedback( false )
	);

	return (
		<Menu.Root modal={ ! inPreview }>
			<Menu.Trigger render={ <Button className="theme__open-in-button" /> }>
				<span className="theme__open-in-label">
					{ translate( 'Start with AI' ) }
					<Icon icon={ chevronDown } size={ 18 } />
				</span>
			</Menu.Trigger>
			<Menu.Popup positioner={ <Menu.Positioner align={ inPreview ? 'end' : 'start' } /> }>
				{ assistants.map( ( assistant ) => (
					<Menu.LinkItem
						key={ assistant.id }
						className="theme__open-in-link"
						href={ assistant.href }
						target="_blank"
						rel="noopener noreferrer"
						closeOnClick
						prefix={
							<span className="theme__open-in-logo-slot">
								<img
									className={ assistant.id === 'studio' ? undefined : 'theme__open-in-logo' }
									src={ assistant.logo }
									width={ assistant.logoSize }
									height={ assistant.logoSize }
									alt=""
								/>
							</span>
						}
						onClick={ ( event ) => {
							if ( assistant.id === 'studio' ) {
								openStudio( event, assistant.href, name, assistant.prompt );
							}
							recordTracksEvent( 'calypso_theme_sheet_open_in_click', {
								assistant: assistant.id,
								...themeProperties,
							} );
						} }
					>
						<Menu.ItemLabel>{ assistant.name }</Menu.ItemLabel>
					</Menu.LinkItem>
				) ) }
				<Menu.Separator />
				<Menu.Item
					ref={ copyRef }
					onClick={ () =>
						recordTracksEvent( 'calypso_theme_sheet_copy_prompt_click', themeProperties )
					}
					closeOnClick={ false }
					prefix={ <Icon icon={ feedback?.success ? check : copy } size={ 20 } /> }
				>
					<Menu.ItemLabel>{ feedback?.label ?? translate( 'Copy prompt' ) }</Menu.ItemLabel>
				</Menu.Item>
			</Menu.Popup>
		</Menu.Root>
	);
}
