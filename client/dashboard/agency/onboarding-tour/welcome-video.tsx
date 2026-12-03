import { __, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import './welcome-video.scss';

/** How long each scene stays up. */
const SCENE_MS = 3500;

interface Scene {
	id: string;
	/** What the camera shows, as a storyboard note. */
	shot: string;
	/** A number big enough to read at a glance, set above the lines. */
	big?: string;
	/** Names set as chips, so the stage shows what the shot note says. */
	chips?: string[];
	/** One string a line, kept short so no line ends on a single word. */
	lines: string[];
	/** One person from the partner team, talking to camera. */
	speaker?: boolean;
}

/**
 * Prototype: a storyboard standing in for a real video the team would record. Mostly one person
 * from the partner team talking to camera, welcoming the agency to the program, with a couple of
 * cutaways for the overview. A general script, not final copy. Rates are the program's published
 * ones (automattic.com/for-agencies/program-incentives).
 */
function getScenes(): Scene[] {
	return [
		{
			id: 'hello',
			shot: __( 'To camera: a personal welcome' ),
			lines: [ __( 'Hi, and welcome' ), __( 'to Automattic for Agencies.' ) ],
			speaker: true,
		},
		{
			id: 'program',
			shot: __( 'To camera: what the program is' ),
			lines: [ __( 'We’re here to help your agency' ), __( 'grow with WordPress.' ) ],
			speaker: true,
		},
		{
			id: 'dashboard',
			shot: __( 'Cutaway: what the dashboard does' ),
			chips: [ __( 'Sites' ), __( 'Products' ), __( 'Referrals' ) ],
			lines: [ __( 'Run client sites, buy at agency' ), __( 'prices, and refer your clients.' ) ],
		},
		{
			id: 'earn',
			shot: __( 'Cutaway: what referrals earn' ),
			big: __( '50% · 20%' ),
			lines: [ __( 'Earn on Jetpack, Woo' ), __( 'and hosting you refer.' ) ],
		},
		{
			id: 'next',
			shot: __( 'To camera: take the tour, say hi' ),
			lines: [ __( 'Take the quick tour,' ), __( 'and book a call with us any time.' ) ],
			speaker: true,
		},
	];
}

export default function WelcomeVideo( {
	className,
	autoPlay = false,
	art,
	team,
	onItemClick,
}: {
	className?: string;
	/** Starts on its own, unless reduced motion is asked for. */
	autoPlay?: boolean;
	art: string;
	team: { name: string; avatar: string }[];
	onItemClick?: ( id: string ) => void;
} ) {
	const scenes = getScenes();
	// -1 is the cover, before it plays and after it ends.
	const [ shouldAutoPlay ] = useState(
		() => autoPlay && ! window.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches
	);
	const [ sceneIndex, setSceneIndex ] = useState( shouldAutoPlay ? 0 : -1 );
	const [ isPlaying, setIsPlaying ] = useState( shouldAutoPlay );
	const scene = sceneIndex >= 0 ? scenes[ sceneIndex ] : null;

	const toggle = () => {
		if ( sceneIndex === -1 ) {
			onItemClick?.( 'welcome-video' );
			setSceneIndex( 0 );
			setIsPlaying( true );
			return;
		}
		setIsPlaying( ! isPlaying );
	};

	const next = () => {
		if ( sceneIndex < scenes.length - 1 ) {
			setSceneIndex( sceneIndex + 1 );
		} else {
			setSceneIndex( -1 );
			setIsPlaying( false );
		}
	};

	// Stands in for whoever records it; no name, since who that is isn't settled.
	const speaker = (
		<span className="a4a-home-welcome__speaker">
			<img src={ team[ 0 ].avatar } alt="" />
		</span>
	);

	return (
		<div
			className={ clsx( 'a4a-home-welcome__video', className, {
				'is-playing': isPlaying,
				'is-paused': scene && ! isPlaying,
			} ) }
		>
			<img className="a4a-home-welcome__art" src={ art } alt="" />
			{ scene ? (
				<div key={ scene.id } className="a4a-home-welcome__scene" aria-live="polite">
					{ scene.speaker && speaker }
					{ scene.big && <span className="a4a-home-welcome__scene-big">{ scene.big }</span> }
					{ scene.chips && (
						<span
							className="a4a-home-welcome__chips"
							// Four chips sit two by two; fewer stay on one row.
							style={
								{
									'--a4a-chip-columns': scene.chips.length === 4 ? 2 : scene.chips.length,
								} as CSSProperties
							}
						>
							{ scene.chips.map( ( chip ) => (
								<span key={ chip }>{ chip }</span>
							) ) }
						</span>
					) }
					<span className="a4a-home-welcome__scene-text">
						{ scene.lines.map( ( line ) => (
							<span key={ line }>{ line }</span>
						) ) }
					</span>
				</div>
			) : (
				<div className="a4a-home-welcome__cover">
					{ speaker }
					<span className="a4a-home-welcome__scene-text">
						<span>{ __( 'A welcome from' ) }</span>
						<span>{ __( 'the partner team' ) }</span>
					</span>
				</div>
			) }
			<span className="a4a-home-welcome__storyboard">
				{ scene
					? sprintf(
							/* translators: 1: scene number, 2: number of scenes, 3: what the camera shows */
							__( 'Storyboard %1$d/%2$d: %3$s' ),
							sceneIndex + 1,
							scenes.length,
							scene.shot
						)
					: __( 'Placeholder video' ) }
			</span>
			{ scene && (
				<div className="a4a-home-welcome__progress" aria-hidden="true">
					{ scenes.map( ( item, index ) => (
						<span
							key={ item.id }
							className={ clsx( {
								'is-done': index < sceneIndex,
								'is-current': index === sceneIndex,
							} ) }
						>
							{ index === sceneIndex && (
								<span
									key={ sceneIndex }
									style={ { animationDuration: `${ SCENE_MS }ms` } }
									onAnimationEnd={ next }
								/>
							) }
						</span>
					) ) }
				</div>
			) }
			<button
				type="button"
				className="a4a-home-welcome__play"
				aria-label={ isPlaying ? __( 'Pause' ) : __( 'Play a welcome from the partner team' ) }
				onClick={ toggle }
			/>
		</div>
	);
}
