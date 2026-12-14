import { translate as translateMethod } from 'i18n-calypso';

export const getAutomatticBrandingNoun = ( translate: typeof translateMethod ) => {
	const automatticRoger = [
		translate( 'An {{Automattic/}} brainchild', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
		translate( 'An {{Automattic/}} contraption', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
		translate( 'An {{Automattic/}} creation', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
		translate( 'An {{Automattic/}} experiment', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
		translate( 'An {{Automattic/}} invention', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
		translate( 'An {{Automattic/}} joint', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
		translate( 'An {{Automattic/}} medley', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
		translate( 'An {{Automattic/}} opus', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
		translate( 'An {{Automattic/}} production', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
		translate( 'An {{Automattic/}} ruckus', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
		translate( 'An {{Automattic/}} thingamajig', {
			components: { Automattic: <AutomatticBrand /> },
			comment:
				'Branding to be shown on the Footer of the page, Automattic\'s variable will always contains the word "Automattic"',
		} ),
	];

	const branding = automatticRoger[ Math.floor( Math.random() * ( 10 - 0 + 1 ) + 0 ) ];

	return branding;
};

export function AutomatticBrand() {
	return (
		<>
			<span className="lp-hidden">Automattic</span>
			<svg
				className="lp-icon lp-icon--custom-automattic-footer lp-color-primary"
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 143 12"
				aria-hidden="true"
			>
				<path d="M53.01 4.19a.749.749 0 0 0-1.033.226L50.225 7.13a.748.748 0 0 0 .219 1.035.748.748 0 0 0 1.033-.226l1.752-2.713a.748.748 0 0 0-.219-1.035Zm88.303-.303c-.922-.845-2.274-1.644-4.102-1.644-2.735 0-4.272 1.874-4.272 3.826v.2c0 1.935 1.552 3.748 4.41 3.748 1.705 0 3.118-.814 4.01-1.644l1.152 1.214c-1.122 1.106-3.027 2.043-5.285 2.043-3.872 0-6.222-2.52-6.222-5.285v-.338c0-2.765 2.565-5.377 6.314-5.377 2.166 0 4.133.906 5.193 2.043l-1.198 1.214Zm-16.931 7.343V1.967c.768 0 1.076-.415 1.076-.968h.814V11.23h-1.89Zm-9.202-8.633v8.633h-1.92V2.597h-4.471V.999h10.862v1.598h-4.471Zm-14.088 0v8.633h-1.92V2.597H94.7V.999h10.862v1.598h-4.471Zm-14.21.399-2.228 4.302h4.532L86.88 2.996Zm4.408 8.234-1.352-2.534h-6.007l-1.306 2.534h-2.028L86.128 1h1.598l5.623 10.231H91.29Zm-16.438 0V3.134l-.507.891-4.287 7.205h-.937l-4.24-7.205-.507-.89v8.095H62.5V1h2.657l4.04 7.02.477.86.477-.86L74.145 1h2.627V11.23h-1.92ZM37.765 2.597v8.633h-1.92V2.597h-4.471V.999h10.862v1.598h-4.471ZM21.587 11.63c-3.671 0-5.377-1.997-5.377-4.655V.999h1.905v6.007c0 1.89 1.245 3.01 3.61 3.01 2.428 0 3.427-1.12 3.427-3.01V.999h1.92v5.976c0 2.535-1.628 4.655-5.485 4.655ZM6.394 2.996 4.166 7.298h4.532L6.394 2.996Zm4.409 8.234L9.45 8.696H3.444L2.138 11.23H.11L5.64 1H7.24L12.86 11.23h-2.058ZM55.8 5.992c0-1.982-1.444-3.75-4.056-3.75-2.611 0-4.04 1.768-4.04 3.75v.245c0 1.982 1.429 3.78 4.04 3.78 2.612 0 4.056-1.798 4.056-3.78v-.245Zm-4.056 5.638c-3.626 0-5.976-2.612-5.976-5.331V5.96c0-2.766 2.35-5.331 5.976-5.331 3.642 0 5.992 2.565 5.992 5.331V6.3c0 2.72-2.35 5.331-5.992 5.331Z"></path>
			</svg>
		</>
	);
}
