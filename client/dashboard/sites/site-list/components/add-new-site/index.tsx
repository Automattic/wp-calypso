import { JetpackLogo } from '@automattic/components/src/logos/jetpack-logo';
import { WordPressLogo } from '@automattic/components/src/logos/wordpress-logo';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { comment, reusableBlock } from '@wordpress/icons';
import { addQueryArgs } from '@wordpress/url';
import { useEffect, useRef, useState } from 'react';
import { isBlackFriday2026Active } from 'calypso/lib/promotions/black-friday-2026';
import { useMcpTracksAudienceProps } from '../../../../../me/mcp/tracks';
import { useAnalytics } from '../../../../app/analytics';
import OfferCard from '../../../../components/offer-card';
import { wpcomLink } from '../../../../utils/link';
import AiToolView from './ai-tool-view';
import BlackFridayOfferCard from './black-friday-offer-card';
import Column from './column';
import MenuItem from './menu-item';
import type { AddNewSiteProps } from './types';
import './style.scss';

function AddNewSite( { context = 'unknown' }: AddNewSiteProps ) {
	const { recordTracksEvent } = useAnalytics();
	const tracksAudienceProps = useMcpTracksAudienceProps();
	const isDesktop = useViewportMatch( 'medium' );
	const [ showAiTool, setShowAiTool ] = useState( false );
	const [ menuWidth, setMenuWidth ] = useState< number >();
	const menuRef = useRef< HTMLDivElement >( null );
	const aiToolItemRef = useRef< HTMLAnchorElement & HTMLButtonElement >( null );
	const returnedFromAiTool = useRef( false );

	// Back unmounts its own button, so focus goes back to the option that opened the AI tool step.
	useEffect( () => {
		if ( ! showAiTool && returnedFromAiTool.current ) {
			returnedFromAiTool.current = false;
			aiToolItemRef.current?.focus();
		}
	}, [ showAiTool ] );

	const wordpressClick = () => {
		recordTracksEvent( 'calypso_dashboard_sites_new_site_action_click_add' );
		recordTracksEvent( 'calypso_dashboard_sites_new_site_action_click_item', {
			...tracksAudienceProps,
			action: 'wordpress',
		} );
	};
	const jetpackClick = () => {
		recordTracksEvent( 'calypso_dashboard_sites_new_site_action_click_jetpack' );
		recordTracksEvent( 'calypso_dashboard_sites_new_site_action_click_item', {
			...tracksAudienceProps,
			action: 'jetpack',
		} );
	};
	const migrateClick = () => {
		recordTracksEvent( 'calypso_dashboard_sites_new_site_action_click_item', {
			...tracksAudienceProps,
			action: 'migrate',
		} );
	};
	const aiToolClick = () => {
		recordTracksEvent( 'calypso_dashboard_sites_new_site_action_click_item', {
			...tracksAudienceProps,
			action: 'ai-tool',
		} );
		// Only the desktop menu sets the modal's width; the stacked one is as wide as the screen.
		setMenuWidth( isDesktop ? menuRef.current?.offsetWidth : undefined );
		setShowAiTool( true );
	};
	const offerClick = () => {
		recordTracksEvent( 'calypso_dashboard_sites_new_site_action_click_item', {
			...tracksAudienceProps,
			action: 'offer',
		} );
	};

	const Wrapper = isDesktop ? HStack : VStack;

	if ( showAiTool ) {
		return (
			<AiToolView
				width={ isDesktop ? menuWidth : undefined }
				onBack={ () => {
					returnedFromAiTool.current = true;
					setShowAiTool( false );
				} }
			/>
		);
	}

	return (
		<Wrapper ref={ menuRef } alignment="flex-start" spacing={ 6 }>
			<Column title={ __( 'Start a new site' ) }>
				<MenuItem
					icon={ <WordPressLogo /> }
					title={ __( 'Build on WordPress.com' ) }
					description={ __( 'Build it yourself or with the WordPress Agent.' ) }
					onClick={ wordpressClick }
					href={ addQueryArgs( wpcomLink( '/start' ), {
						source: context,
						ref: 'new-site-popover',
					} ) }
					aria-label={ __( 'Build on WordPress.com: start a new site' ) }
				/>
				<MenuItem
					ref={ aiToolItemRef }
					icon={ comment }
					title={ __( 'Build with your AI' ) }
					description={ __( 'Connect ChatGPT or Claude and build your site by chatting.' ) }
					onClick={ aiToolClick }
					aria-label={ __(
						'Build with your AI: start a new site with ChatGPT, Claude or another AI tool'
					) }
				/>
			</Column>
			<Column title={ __( 'Bring an existing site' ) }>
				<MenuItem
					icon={ reusableBlock }
					title={ __( 'Migrate to WordPress.com' ) }
					description={ __( 'Bring your site to the world’s best WordPress host.' ) }
					onClick={ migrateClick }
					href={ wpcomLink( `/setup/site-migration?source=${ context }&ref=new-site-popover` ) }
					aria-label={ __( 'Migrate an existing WordPress site' ) }
				/>
				<MenuItem
					icon={ <JetpackLogo /> }
					title={ __( 'Via the Jetpack plugin' ) }
					description={ __( 'Install the Jetpack plugin on an existing site.' ) }
					onClick={ jetpackClick }
					href={ wpcomLink( `/jetpack/connect?cta_from=${ context }&cta_id=add-site` ) }
					aria-label={ __( 'Add site via the Jetpack plugin' ) }
				/>
			</Column>

			{ isBlackFriday2026Active() ? (
				<BlackFridayOfferCard onClick={ offerClick } />
			) : (
				<OfferCard layout="stacked" onClick={ offerClick } />
			) }
		</Wrapper>
	);
}

export default AddNewSite;
