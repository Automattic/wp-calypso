import apiFetch from '@wordpress/api-fetch';
import * as audio from '@wordpress/block-library/build-module/audio';
import * as button from '@wordpress/block-library/build-module/button';
import * as buttons from '@wordpress/block-library/build-module/buttons';
import * as code from '@wordpress/block-library/build-module/code';
import * as column from '@wordpress/block-library/build-module/column';
import * as columns from '@wordpress/block-library/build-module/columns';
import * as cover from '@wordpress/block-library/build-module/cover';
import * as gallery from '@wordpress/block-library/build-module/gallery';
import * as group from '@wordpress/block-library/build-module/group';
import * as heading from '@wordpress/block-library/build-module/heading';
import * as html from '@wordpress/block-library/build-module/html';
import * as image from '@wordpress/block-library/build-module/image';
import * as list from '@wordpress/block-library/build-module/list';
import * as listItem from '@wordpress/block-library/build-module/list-item';
import * as missing from '@wordpress/block-library/build-module/missing';
import * as paragraph from '@wordpress/block-library/build-module/paragraph';
import * as preformatted from '@wordpress/block-library/build-module/preformatted';
import * as pullquote from '@wordpress/block-library/build-module/pullquote';
import * as quote from '@wordpress/block-library/build-module/quote';
import * as separator from '@wordpress/block-library/build-module/separator';
import * as spacer from '@wordpress/block-library/build-module/spacer';
import * as table from '@wordpress/block-library/build-module/table';
import * as video from '@wordpress/block-library/build-module/video';
import {
	parse,
	serialize,
	setDefaultBlockName,
	setGroupingBlockName,
	setUnregisteredTypeHandlerName,
} from '@wordpress/blocks';
import '@wordpress/format-library';

[
	audio,
	button,
	buttons,
	code,
	column,
	columns,
	cover,
	gallery,
	group,
	heading,
	html,
	image,
	list,
	listItem,
	missing,
	paragraph,
	preformatted,
	pullquote,
	quote,
	separator,
	spacer,
	table,
	video,
].forEach( ( block ) => block.init() );
setDefaultBlockName( paragraph.name );
setUnregisteredTypeHandlerName( missing.name );
setGroupingBlockName( group.name );

apiFetch.use( () => Promise.reject( new Error( 'The editor makes no REST requests.' ) ) );

export const splitBlocks = ( content: string ) =>
	parse( content ).map( ( block ) => serialize( block ) );

export const joinBlocks = ( blocks: string[] ) => blocks.join( '\n\n' );
