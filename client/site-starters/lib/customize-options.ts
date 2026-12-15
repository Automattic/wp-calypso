import { isEnabled } from '@automattic/calypso-config';

export type StarterContentPack = {
	slug: string;
	name: string;
	image: string;
};

export type StarterFontPair = {
	slug: string;
	name: string;
	heading: string;
	headingWeight: number;
	body: string;
};

export type StarterPalette = {
	slug: string;
	name: string;
	background: string;
	foreground: string;
	accent: string;
};

export type StarterCustomizeOptions = {
	contentPacks: StarterContentPack[];
	fontPairs: StarterFontPair[];
	palettes: StarterPalette[];
};

const EMPTY_OPTIONS: StarterCustomizeOptions = { contentPacks: [], fontPairs: [], palettes: [] };

const unsplash = ( id: string ) =>
	`https://images.unsplash.com/${ id }?w=160&h=100&fit=crop&auto=format`;

// Taken from the portfolio starter's themes, for trying the pickers out locally until the
// starters endpoint returns each starter's own content packs, font pairs and palettes.
const DEMO_OPTIONS: StarterCustomizeOptions = {
	contentPacks: [
		{
			slug: 'studio',
			name: 'Design studio',
			image: unsplash( 'photo-1614036634955-ae5e90f9b9eb' ),
		},
		{
			slug: 'agency',
			name: 'Branding agency',
			image: unsplash( 'photo-1608571423902-eed4a5ad8108' ),
		},
		{
			slug: 'illustrator',
			name: 'Illustrator',
			image: unsplash( 'photo-1579965342575-16428a7c8881' ),
		},
		{
			slug: 'architect',
			name: 'Architecture practice',
			image: unsplash( 'photo-1524230572899-a752b3835840' ),
		},
	],
	fontPairs: [
		{ slug: 'geist', name: 'Geist', heading: 'Geist', headingWeight: 700, body: 'Geist' },
		{
			slug: 'instrument',
			name: 'Instrument Serif and Geist',
			heading: 'Instrument Serif',
			headingWeight: 400,
			body: 'Geist',
		},
		{
			slug: 'instrument-sans',
			name: 'Instrument Sans',
			heading: 'Instrument Sans',
			headingWeight: 600,
			body: 'Instrument Sans',
		},
		{
			slug: 'fraunces',
			name: 'Fraunces and DM Sans',
			heading: 'Fraunces',
			headingWeight: 600,
			body: 'DM Sans',
		},
		{
			slug: 'inter-tight',
			name: 'Inter Tight',
			heading: 'Inter Tight',
			headingWeight: 600,
			body: 'Inter Tight',
		},
		{
			slug: 'newsreader',
			name: 'Newsreader and Archivo',
			heading: 'Newsreader',
			headingWeight: 500,
			body: 'Archivo',
		},
		{
			slug: 'bricolage',
			name: 'Bricolage Grotesque',
			heading: 'Bricolage Grotesque',
			headingWeight: 700,
			body: 'Bricolage Grotesque',
		},
	],
	palettes: [
		{
			slug: 'paper',
			name: 'Paper',
			background: '#fafaf7',
			foreground: '#111110',
			accent: '#ff3b1f',
		},
		{
			slug: 'fjord',
			name: 'Fjord',
			background: '#f5f6f7',
			foreground: '#10151b',
			accent: '#48698a',
		},
		{
			slug: 'daylight',
			name: 'Daylight',
			background: '#ffffff',
			foreground: '#141414',
			accent: '#ff5a36',
		},
		{
			slug: 'archive',
			name: 'Archive',
			background: '#f2efe6',
			foreground: '#161514',
			accent: '#1f5fd1',
		},
		{
			slug: 'darkroom',
			name: 'Darkroom',
			background: '#0d0d0c',
			foreground: '#ece9e2',
			accent: '#e7b24c',
		},
	],
};

/**
 * The content packs, font pairs and palettes a starter can be switched to. The endpoint has none
 * yet, so only the dev-only demo set is returned.
 */
export function getStarterCustomizeOptions(): StarterCustomizeOptions {
	return isEnabled( 'site-starters/demo-customize' ) ? DEMO_OPTIONS : EMPTY_OPTIONS;
}

/**
 * The Google Fonts stylesheet that draws each font pair's "Aa" in its own heading font.
 */
export function getFontPairsStylesheetUrl( fontPairs: StarterFontPair[] ): string | null {
	const families = [ ...new Set( fontPairs.map( ( { heading } ) => heading ) ) ];

	if ( ! families.length ) {
		return null;
	}

	const query = families
		.map( ( family ) => `family=${ family.replace( / /g, '+' ) }:wght@400;500;600;700` )
		.join( '&' );

	return `https://fonts.googleapis.com/css2?${ query }&display=swap`;
}
