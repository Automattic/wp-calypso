import { getImageEdit, mapImageEdit, type ImageEditorState } from '@wordpress/image-editor';
import type { ImageEditModifier } from '../../utils/image-edit-modifiers';

export function getImageEditModifiers( state: ImageEditorState ): ImageEditModifier[] {
	const edit = getImageEdit( state );
	if ( ! edit ) {
		return [];
	}

	return mapImageEdit< ImageEditModifier >( edit, {
		flip: ( flip ) => ( { type: 'flip', args: { flip } } ),
		rotation: ( angle ) => ( { type: 'rotate', args: { angle } } ),
		crop: ( { x, y, width, height } ) => ( {
			type: 'crop',
			args: {
				left: x * 100,
				top: y * 100,
				width: width * 100,
				height: height * 100,
			},
		} ),
	} );
}
