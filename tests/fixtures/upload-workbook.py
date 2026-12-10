import openpyxl,sys
w=openpyxl.Workbook();s=w.active;s.title='OFFICIAL_DATASTORE'
s.append(['Inactive Indicator','Program Unique ID','Program','Program Code','Level Code','Degree Code','Major Code','Concentration Code','Campus Code','Minor Code','Field or Profession Name','NC Credential Name','North Carolina','California'])
yes='Yes.  This program satisfies the educational requirements for licensure in this state.'
no="No.  This program does NOT satisfy the state's licensure requirements and there is no known alternative pathway for licensure."
s.append([False,'TEST-MA--M-','Master of Arts in Test Counseling','TEST-MA','GR','MA','TEST',None,'M',None,'Counseling','Test credential',yes,no])
if len(sys.argv)>2:s.append([False,'TEST-MA--M-','Duplicate program','DUP-MA','GR','MA','DUP',None,'M',None,'Counseling','Test credential',yes,no])
s=w.create_sheet('STATES');s.append(['STATE','STATE_DESC']);s.append(['NC','North Carolina']);s.append(['CA','California'])
s=w.create_sheet('ENROLLMENT_ELIGIBILITY_VIEW_UNP');s.append(['PROGRAM_STATE_UID','INACTIVE_IND','PROGRAM_CODE','LEVEL_CODE','DEGREE_CODE','MAJOR_CODE','CONCENTRATION_CODE','CAMPUS_CODE','STATE_FULL_NAME','ELIGIBLE_TO_ENROLL_IND'])
for code,state,value in [('NC','North Carolina','Yes'),('CA','California','No')]:s.append(['TEST-MA--M--'+code,False,'TEST-MA','GR','MA','TEST',None,'M',state,value])
s=w.create_sheet('DISCLOSURE_TEXT_VIEW_UNPIVOTED');s.append(['PROGRAM_NAME','PROGRAM_CODE','LEVEL_CODE','DEGREE_CODE','MAJOR_CODE','CONCENTRATION_CODE','CAMPUS_CODE','MINOR_CODE','DISCLOSURE_CATEGORY','DISCLOSURE_STATE'])
for state,value in [('North Carolina','Meets'),('California','Does Not Meet')]:s.append(['Master of Arts in Test Counseling','TEST-MA','GR','MA','TEST',None,'M',None,value,state])
w.save(sys.argv[1])
