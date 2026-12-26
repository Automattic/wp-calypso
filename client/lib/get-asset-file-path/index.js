import path from 'path';

export default function getAssetFilePath( filePath ) {
	return path.resolve( 'public', filePath );
}
