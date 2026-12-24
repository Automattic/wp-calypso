module.exports = ( { importSource } = {} ) => ( {
	presets: [ [ require.resolve( './presets/default' ), { importSource } ] ],
} );
