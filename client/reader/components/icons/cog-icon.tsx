// The cog in `@wordpress/icons` has solid teeth, which look heavy beside the Reader's outline icons.
export function CogIcon() {
	return (
		<svg
			viewBox="0 0 24 24"
			width="24"
			height="24"
			// Inline, so that button styles that set `fill` don't make the icon solid.
			style={ { fill: 'none' } }
			stroke="currentColor"
			strokeWidth="1.5"
			strokeLinejoin="round"
			xmlns="http://www.w3.org/2000/svg"
		>
			<path d="M10.03 6.44L10.41 4.16L13.59 4.16L13.97 6.44A5.9 5.9 0 0 1 15.83 7.51L18 6.7L19.58 9.46L17.8 10.92A5.9 5.9 0 0 1 17.8 13.08L19.58 14.54L18 17.3L15.83 16.49A5.9 5.9 0 0 1 13.97 17.56L13.59 19.84L10.41 19.84L10.03 17.56A5.9 5.9 0 0 1 8.17 16.49L6 17.3L4.42 14.54L6.2 13.08A5.9 5.9 0 0 1 6.2 10.92L4.42 9.46L6 6.7L8.17 7.51A5.9 5.9 0 0 1 10.03 6.44Z" />
			<circle cx="12" cy="12" r="2.5" />
		</svg>
	);
}
