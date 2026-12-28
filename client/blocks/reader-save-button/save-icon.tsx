import './style.scss';

export function SaveIcon( { iconSize = 24, saved }: { iconSize: number; saved: boolean } ) {
	return (
		<svg
			className="reader-save-button__icon"
			width={ iconSize }
			height={ iconSize }
			viewBox="0 0 24 24"
			xmlns="http://www.w3.org/2000/svg"
		>
			{ saved ? (
				<path d="M6.5 4h11a1.5 1.5 0 011.5 1.5v14.25a.75.75 0 01-1.19.61L12 15.9l-5.81 4.46A.75.75 0 015 19.75V5.5A1.5 1.5 0 016.5 4z" />
			) : (
				<path
					fillRule="evenodd"
					clipRule="evenodd"
					d="M6.5 4h11a1.5 1.5 0 011.5 1.5v14.25a.75.75 0 01-1.19.61L12 15.9l-5.81 4.46A.75.75 0 015 19.75V5.5A1.5 1.5 0 016.5 4zm0 1.5v12.58l5.06-3.88a.75.75 0 01.88 0l5.06 3.88V5.5h-11z"
				/>
			) }
		</svg>
	);
}
