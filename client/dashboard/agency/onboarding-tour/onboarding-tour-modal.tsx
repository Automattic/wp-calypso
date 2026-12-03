import { useRouter } from '@tanstack/react-router';
import {
	Button,
	__experimentalHStack as HStack,
	__experimentalHeading as Heading,
	Modal,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { getScrollContainer } from '@wordpress/dom';
import { __ } from '@wordpress/i18n';
import { close } from '@wordpress/icons';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../app/auth';
import { Notice } from '../../components/notice';
import PageDots from '../../components/page-dots';
import { Text } from '../../components/text';
import NewTabLabel from '../components/new-tab-label';
import glow from './images/tour/glow.jpg';
import { PATTERNS, TEAM } from './partner-team';
import { getOnboardingTourSections } from './sections';
import WelcomeVideo from './welcome-video';
import type { OnboardingTourLinks, OnboardingTourSectionId } from './sections';
import type { RecordTracksEvent } from '../tiers/types';

import './style.scss';

export interface OnboardingTourModalProps {
	links: OnboardingTourLinks;
	sectionId: OnboardingTourSectionId;
	onSectionChange: ( sectionId: OnboardingTourSectionId ) => void;
	/** Called when an explore button leaves the tour, so the host can offer to resume it. */
	onExplore: ( sectionId: OnboardingTourSectionId, href: string ) => void;
	isExploring?: boolean;
	onClose: () => void;
	onScheduleCall: () => void;
	isSchedulingCall?: boolean;
	recordTracksEvent: RecordTracksEvent;
}

/**
 * The agency welcome tour, one section at a time: its drawing, its text and its own call to
 * action, with Previous, the section dots and Next along the bottom.
 */
export default function OnboardingTourModal( {
	links,
	sectionId: currentSectionId,
	onSectionChange: goToSection,
	onExplore,
	isExploring,
	onClose,
	onScheduleCall,
	isSchedulingCall,
	recordTracksEvent,
}: OnboardingTourModalProps ) {
	const isMobile = useViewportMatch( 'small', '<' );
	const { user } = useAuth();
	const firstName = user?.display_name?.split( ' ' )[ 0 ];
	const sections = useMemo(
		() => getOnboardingTourSections( links, firstName ),
		[ links, firstName ]
	);
	// One signup pattern a visit behind the video, as on the signup form.
	const videoArt = useMemo( () => PATTERNS[ Math.floor( Math.random() * PATTERNS.length ) ], [] );

	const currentIndex = sections.findIndex( ( { id } ) => id === currentSectionId );
	const currentSection = sections[ currentIndex ];
	const isLastSection = currentIndex === sections.length - 1;

	useEffect( () => {
		recordTracksEvent( 'calypso_onboarding_tour_modal_section_view', {
			section: currentSectionId,
		} );
	}, [ currentSectionId, recordTracksEvent ] );

	// Start each section at the top. The router restores the modal's saved scroll after every
	// hash change, so reset it in the next frame, once every listener has run; the event's
	// `hashChanged` is always false here. Only the modal's own scroll container is reset.
	const router = useRouter();
	const tourRef = useRef< HTMLDivElement >( null );
	useEffect( () => {
		let lastHash = router.state.location.hash;
		let frame = 0;
		const unsubscribe = router.subscribe( 'onRendered', ( { toLocation } ) => {
			if ( toLocation.hash === lastHash ) {
				return;
			}
			lastHash = toLocation.hash;
			cancelAnimationFrame( frame );
			frame = requestAnimationFrame( () => {
				const tour = tourRef.current;
				const container = getScrollContainer( tour );
				if ( tour && container && tour.closest( '[role="dialog"]' )?.contains( container ) ) {
					container.scrollTop = 0;
				}
			} );
		} );
		return () => {
			unsubscribe();
			cancelAnimationFrame( frame );
		};
	}, [ router ] );

	// The line above the buttons shows only when this section's own content runs under them.
	// Every section is as tall as the longest, so the modal can scroll on empty space.
	const [ isScrollable, setIsScrollable ] = useState( false );
	useEffect( () => {
		const tour = tourRef.current;
		const container = tour?.closest< HTMLElement >( '.components-modal__content' );
		if ( ! tour || ! container ) {
			return;
		}
		const check = () => {
			const content = tour.querySelector( '.a4a-onboarding-tour-slide.is-current > *' );
			const actions = tour.querySelector( '.a4a-onboarding-tour-actions' );
			if ( ! content || ! actions ) {
				return;
			}
			setIsScrollable(
				content.getBoundingClientRect().bottom > actions.getBoundingClientRect().top + 1
			);
		};
		check();
		const observer = new ResizeObserver( check );
		observer.observe( tour );
		observer.observe( container );
		container.addEventListener( 'scroll', check, { passive: true } );
		return () => {
			observer.disconnect();
			container.removeEventListener( 'scroll', check );
		};
	}, [ currentSectionId ] );

	const onNext = () => {
		recordTracksEvent( 'calypso_a4a_onboarding_tour_next_benefit_click', {
			section: currentSectionId,
		} );
		goToSection( sections[ currentIndex + 1 ].id );
	};

	const onPrevious = () => {
		recordTracksEvent( 'calypso_a4a_onboarding_tour_previous_click', {
			section: currentSectionId,
		} );
		goToSection( sections[ currentIndex - 1 ].id );
	};

	const onDone = () => {
		recordTracksEvent( 'calypso_a4a_onboarding_tour_end_tour_click' );
		onClose();
	};

	// Each section's own call to action, under its text: leave for that screen, or book the call.
	const getSectionAction = ( section: ( typeof sections )[ number ], isLast: boolean ) => {
		if ( isLast ) {
			return (
				<Button
					variant="secondary"
					isBusy={ isSchedulingCall }
					disabled={ isSchedulingCall }
					onClick={ () => {
						recordTracksEvent( 'calypso_a4a_overview_growth_accelerator_schedule_call_click' );
						onScheduleCall();
					} }
				>
					<NewTabLabel>{ __( 'Schedule a call' ) }</NewTabLabel>
				</Button>
			);
		}
		if ( ! section.explore ) {
			return null;
		}
		const { label: exploreLabel, href } = section.explore;
		return (
			<Button
				variant="secondary"
				isBusy={ isExploring }
				disabled={ isExploring }
				onClick={ () => {
					recordTracksEvent( 'calypso_a4a_onboarding_tour_explore_feature_click', {
						section: section.id,
					} );
					onExplore( section.id, href );
				} }
			>
				{ exploreLabel }
			</Button>
		);
	};

	// There's nothing before the first section, so Previous is hidden there; it keeps its
	// space so the dots and Next don't shift.
	const previousButton = (
		<Button
			className={ clsx( 'a4a-onboarding-tour-nav', { 'is-hidden': currentIndex === 0 } ) }
			variant="secondary"
			disabled={ currentIndex === 0 }
			aria-hidden={ currentIndex === 0 }
			onClick={ onPrevious }
		>
			{ __( 'Previous' ) }
		</Button>
	);
	const nextButton = isLastSection ? (
		<Button className="a4a-onboarding-tour-nav" variant="primary" onClick={ onDone }>
			{ __( 'Done' ) }
		</Button>
	) : (
		<Button className="a4a-onboarding-tour-nav" variant="primary" onClick={ onNext }>
			{ currentSection.nextLabel ?? __( 'Next' ) }
		</Button>
	);

	// The only way between sections now the list beside them is gone.
	const dots = (
		<PageDots
			count={ sections.length }
			current={ currentIndex }
			label={ __( 'Tour sections' ) }
			getDotLabel={ ( index ) => sections[ index ].title }
			onChange={ ( index ) => {
				recordTracksEvent( 'calypso_onboarding_tour_modal_section_menu_item_swipe', {
					section: sections[ index ].id,
				} );
				goToSection( sections[ index ].id );
			} }
		/>
	);

	return (
		<Modal
			title={ currentSection.title }
			onRequestClose={ () => {
				recordTracksEvent( 'calypso_onboarding_tour_modal_dismissed', { method: 'esc' } );
				onClose();
			} }
			shouldCloseOnClickOutside={ false }
			__experimentalHideHeader
		>
			<div className="a4a-onboarding-tour" ref={ tourRef }>
				<div className="a4a-onboarding-tour-main">
					<div
						className={ clsx( 'a4a-onboarding-tour-close', {
							'is-on-video': currentSection.video,
						} ) }
					>
						<Button
							icon={ close }
							label={ __( 'Close' ) }
							onClick={ () => {
								recordTracksEvent( 'calypso_onboarding_tour_modal_close_button_click' );
								onClose();
							} }
						/>
					</div>
					<div
						className="a4a-onboarding-tour-field"
						style={ { backgroundImage: `url(${ glow })` } }
					>
						{ sections.map( ( section ) => (
							<img
								key={ section.id }
								className={ clsx( 'a4a-onboarding-tour-drawing', {
									'is-visible': section.id === currentSectionId,
								} ) }
								src={ section.drawing }
								alt=""
							/>
						) ) }
						{ currentSection.video && (
							<WelcomeVideo
								className="a4a-onboarding-tour-video"
								autoPlay
								art={ videoArt }
								team={ TEAM }
								onItemClick={ () =>
									recordTracksEvent( 'calypso_onboarding_tour_modal_video_play', {
										section: currentSection.id,
									} )
								}
							/>
						) }
					</div>
					<div className="a4a-onboarding-tour-content">
						<VStack spacing={ 4 } justify="flex-start">
							<VStack spacing={ 4 } justify="flex-start">
								<div className="a4a-onboarding-tour-slides">
									{ sections.map( ( section ) => (
										<div
											key={ section.id }
											className={ clsx( 'a4a-onboarding-tour-slide', {
												'is-current': section.id === currentSectionId,
											} ) }
											aria-hidden={ section.id !== currentSectionId }
										>
											<VStack spacing={ 4 } justify="flex-start">
												<Heading level={ 2 } size={ 20 } weight={ 500 }>
													{ section.heading }
												</Heading>
												<VStack spacing={ 2 }>
													{ section.descriptions.map( ( description, index ) => (
														<Text key={ index } as="p" lineHeight="20px">
															{ description }
														</Text>
													) ) }
												</VStack>
												{ section.hint && <Notice variant="info">{ section.hint }</Notice> }
												{ getSectionAction(
													section,
													section.id === sections[ sections.length - 1 ].id
												) && (
													<div>
														{ getSectionAction(
															section,
															section.id === sections[ sections.length - 1 ].id
														) }
													</div>
												) }
											</VStack>
										</div>
									) ) }
								</div>
							</VStack>

							<div
								className={ clsx( 'a4a-onboarding-tour-actions', {
									'is-scrollable': isScrollable,
								} ) }
							>
								{ isMobile ? (
									<VStack spacing={ 3 }>
										{ dots }
										<HStack justify="space-between">
											{ previousButton }
											{ nextButton }
										</HStack>
									</VStack>
								) : (
									<HStack justify="space-between" alignment="center">
										{ previousButton }
										{ dots }
										{ nextButton }
									</HStack>
								) }
							</div>
						</VStack>
					</div>
				</div>
			</div>
		</Modal>
	);
}
