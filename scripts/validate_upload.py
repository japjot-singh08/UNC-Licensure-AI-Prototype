"""Validate an uploaded workbook in an isolated staging directory, never live data."""
import contextlib, io, json, sys, zipfile
from import_workbook import run

def validate(source, target):
    with zipfile.ZipFile(source) as archive:
        if sum(i.file_size for i in archive.infolist()) > 200 * 1024 * 1024:
            raise ValueError('This workbook expands beyond the supported size. Please upload a smaller datastore.')
        if any(i.flag_bits & 1 for i in archive.infolist()):
            raise ValueError('Password-protected workbooks are not supported. Upload an unencrypted .xlsx copy.')
    with contextlib.redirect_stdout(io.StringIO()):
        result = run(source, target)
    unknown = [x for x in result['warnings'] if x.startswith('Unknown/blank determination')]
    if unknown:
        raise ValueError('A state determination is blank or unrecognized. Use the datastore’s approved determination values. ' + unknown[0])
    return result

if __name__ == '__main__':
    try:
        validate(sys.argv[1], sys.argv[2])
        print(json.dumps({'ok': True}))
    except Exception as error:
        message = str(error)
        if isinstance(error, KeyError):
            message = 'A required worksheet or column is missing: ' + str(error)
        elif 'Nonunique program identity' in message:
            message = 'Two programs have the same Program Unique ID or identifying codes. Correct the duplicate rows before uploading.'
        elif 'Missing program ID' in message:
            message = 'A program is missing its supplied Program Unique ID. Ask the workbook owner to complete it. ' + message
        elif 'Unmatched program' in message:
            message = 'An enrollment or disclosure row does not match a program in OFFICIAL_DATASTORE. Update the workbook views as well. ' + message
        elif 'formula cache' in message.lower() or 'Cached Excel formula error' in message:
            message = 'Some workbook formulas do not have valid saved values. Recalculate and save the complete workbook in its source spreadsheet application, then upload it again. ' + message
        print(json.dumps({'error': message[:1500]}))
        sys.exit(1)
