import { getImageEdit, mapImageEdit, type ImageEditorState } from '@wordpress/image-editor';
import type { ImageEditModifier } from '../../utils/image-edit-modifiers';

export function getImageEditModifiers( state: ImageEditorState ): ImageEditModifier[] {
	const edit = getImageEdit( state );
	if ( ! edit ) {
		return [];
	}

	// Flipping both axes equals a 180° rotation, so a flip + 180° edit is a no-op.
	if ( edit.flip?.horizontal && edit.flip.vertical ) {
		delete edit.flip;
		edit.rotation = ( ( edit.rotation ?? 0 ) + 180 ) % 360 || undefined;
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
