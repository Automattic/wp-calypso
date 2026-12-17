export const generateMockedStarterDesigns = () => {
	return {
		static: {
			designs: [
				{
					slug: 'assembler',
					title: 'Assembler',
					description: '',
					recipe: { stylesheet: 'pub/assembler' },
					categories: [],
					is_virtual: false,
					preview_data: null,
					theme_tier: { slug: 'free', feature: '', platform: 'simple' },
				},
			],
		},
	};
};

export const generateMockedStarterDesignDetails = () => {
	return {};
};
