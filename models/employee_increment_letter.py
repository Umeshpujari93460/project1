# -*- coding: utf-8 -*-
from odoo import api, fields, models, _
import logging
import datetime
from datetime import date
import urllib.parse
import base64
import json
from io import BytesIO
from odoo.exceptions import ValidationError
import xlsxwriter
import xlrd
from odoo.tools.pdf import merge_pdf
from PyPDF2 import PdfFileWriter, PdfFileReader
from ast import literal_eval
import re
import traceback

INCREMENT_LETTER_TYPE = [('Increment Letter', 'Increment Letter'), ('Offer Letter', 'Offer Letter')]


class employee_increment_letter_data(models.Model):
    _name = 'employee.increment.letter.data'
    _description = "Employee Increment Letter Data"

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    effective_date = fields.Date("Effective Date")
    approved_date = fields.Date("Approved Date")
    fiscalyear_id = fields.Many2one("account.fiscalyear", required=True)
    status = fields.Selection([('Initiated', 'Initiated'), ('Approved', 'Approved'), ('Rejected', 'Rejected')], default='Initiated')
    notice = fields.Text("Notice")
    employee_designation = fields.Char("Employee Designation")
    employee_location = fields.Char("Employee Location")
    template_id = fields.Many2one("email.template", "Email Template")
    document_signature = fields.Text("Document Signature")
    # monthly_data = fields.Text("Monthly Data")
    # yearly_data = fields.Text("Yearly Data")
    increment_component_data = fields.Text("Increment Component Data")
    active = fields.Boolean("Active", default=True)
    type = fields.Selection(INCREMENT_LETTER_TYPE, "Type", default='Offer Letter', required=True)
    is_current_salary_structure = fields.Boolean("Is Current Salary Structure", default=False)

    def write(self, vals):
        cr = self.env.cr
        for record in self:
            if 'is_current_salary_structure' in vals and vals['is_current_salary_structure']:
                cr.execute("""UPDATE employee_increment_letter_data SET is_current_salary_structure = false WHERE id = {0}; """.format(record.id))
        return super(employee_increment_letter_data, self).write(vals)

    @api.model
    def create(self, vals):
        cr = self.env.cr
        uid = self.env.user.id
        existingDraftIncremenetObj = self.env['employee.increment.letter.data'].with_context(active_test=False).search([('fiscalyear_id', '=', int(vals['fiscalyear_id'])), ('employee_id', '=', int(vals['employee_id'])), ('status', '=', 'Initiated')])
        if existingDraftIncremenetObj:
            existingDraftIncremenetObj.unlink()
        if 'type' in vals and vals['type'] and vals['type'] == 'Offer Letter':
            vals['is_current_salary_structure'] = True
            vals['status'] = 'Approved'
            vals['active'] = True
        res = super(employee_increment_letter_data, self).create(vals)
        return res

    @api.model
    def get_employee_salary_details(self, data):
        if 'is_authentication_required' in data and data['is_authentication_required']:
            base64_password = data['password']
            base64_bytes = base64_password.encode()
            password_bytes = base64.b64decode(base64_bytes)
            password = password_bytes.decode()
            password = urllib.parse.unquote(password)
            self.env['res.users']._check_credentials(password, {'interactive': False})
        # salary_data = self.env['employee.increment.letter.data'].search_read([('employee_id','=',data['employee_id']),('status','=','Approved'),('effective_date','<=',datetime.datetime.utcnow())], fields=[],order='effective_date desc',limit=1)
        # if not salary_data:
        #   salary_data = self.env['employee.increment.letter.data'].search_read([('employee_id','=',data['employee_id']),('status','=','Approved'),('active','=',False),('effective_date','<=',datetime.datetime.utcnow())], fields=[],order='effective_date desc',limit=1)
        salary_data = []
        if 'employee_id' in data and data['employee_id']:
            salary_data = self.env['employee.increment.letter.data'].with_context(active_test=False).search_read([('employee_id', '=', data['employee_id']), ('is_current_salary_structure', '=', True)], fields=[], order='effective_date desc', limit=1)
            for data in salary_data:
                if 'increment_component_data' in data and data['increment_component_data']:
                    data['increment_component_data'] = json.loads(data['increment_component_data'].replace("'", '"'))
                    for increment_component_data in data['increment_component_data']:
                        increment_component_obj = self.env['increment.letter.components'].search([('id', '=', int(increment_component_data['payslip_component'][0]))])
                        increment_component_data['payslip_component'].append(increment_component_obj.display_name)
                    data['increment_component_data'] = sorted(data['increment_component_data'], key=lambda d: d['payslip_component'][2])
                else:
                    data['increment_component_data'] = []
                if 'notice' in data and data['notice']:
                    data['notice'] = json.loads(data['notice'].replace("'", '"'))
                else:
                    data['notice'] = []
        salary_data = salary_data[0] if salary_data else []
        return salary_data

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(employee_increment_letter_data, self).read(fields=fields, load=load)
        for res in result:
            if 'effective_date' in res and res['effective_date']:
                res['effective_date'] = res['effective_date'].strftime("%d/%m/%Y")
        return result

    @api.model
    def save_employee_salary_data(self, data):
        cr = self._cr
        data['status'] = 'Approved'
        if 'effective_date' in data:
            if data['effective_date']:
                data['effective_date'] = datetime.datetime.strptime(data['effective_date'], "%d/%m/%Y")
            else:
                data['effective_date'] = False
        fiscalyearObj = self.env['account.fiscalyear'].get_current_fiscalyear(exception=False)
        # fiscalyearObj = self.env['account.fiscalyear'].search([('code','=',str(date.today().year)[-2:]+'-'+str(date.today().year+1)[-2:])])
        if fiscalyearObj:
            data['fiscalyear_id'] = fiscalyearObj.id
        else:
            raise ValidationError(_("Fiscal Year - {0} doesn't exist.".format(fiscalyearObj.code)))
        if 'increment_component_data' in data and data['increment_component_data']:
            for increment_data in data['increment_component_data']:
                if 'payslip_component' in increment_data and increment_data['payslip_component'] and 'amount' in increment_data and increment_data['amount']:
                    increment_component_obj = self.env['increment.letter.components'].search([('id', '=', int(increment_data['payslip_component'][0]))])
                    increment_data['payslip_component'].append(increment_component_obj.sequence)
                    data['x_' + self.env.company.alias_name.lower() + '_' + increment_data['payslip_component'][1].lower().replace(" ", "_")] = float(increment_data['amount'])
        if 'id' in data and data['id']:
            employee_increment_letter_Obj = self.env['employee.increment.letter.data'].with_context(active_test=False).browse(int(data['id']))
            if employee_increment_letter_Obj:
                employee_increment_letter_Obj.write(data)
        else:
            data['is_current_salary_structure'] = True
            self.env['employee.increment.letter.data'].create(data)
        return True

    @api.model
    def import_increment_letter_files(self, data):
        cr = self._cr
        docSignObj = self.env['employee.document.signature'].search([('active', '=', True)], order='create_date DESC', limit=1)
        try:
            excel_file = base64.decodebytes(bytes(data['zipObj'], 'utf-8'))  # base64.decodebytes(self.import_data)
            wbk = xlrd.open_workbook(file_contents=excel_file)
            sheet = wbk.sheet_by_index(0)
            row_length = sheet.nrows
            col_length = sheet.ncols
            headings = [str(cell.value) for cell in sheet.row(0)]
            finalDictlist = []
            # employee_increment_letter_model = self.env['employee.increment.letter.data']
            for row in range(1, row_length):
                row_data = []
                for col in range(0, col_length):
                    row_data.append(sheet.cell_value(row, col))
                finalDictlist.append({headings[i]: row_data[i] for i in range(len(headings))})
            for finalDict in finalDictlist:
                dataDict = {}
                incrementFinalDatList = []
                noticeFinalDatList = []
                # monthlyDataDict = {}
                # yearlyDataDict = {}
                for index, (key, value) in enumerate(finalDict.items()):
                    if key == 'Employee ID' and value:
                        empObj = self.env['employee.profile'].search([('employee_internal_id', '=', value.strip())])
                        if empObj:
                            dataDict['employee_id'] = empObj.id  # if empObj.middle_name and empObj.last_name:  #     employee_full_name = empObj.first_name + ' ' + empObj.middle_name + ' ' + empObj.last_name  # elif empObj.last_name:  #     employee_full_name = empObj.first_name + ' ' + empObj.last_name  # else:  #     employee_full_name = empObj.first_name  # dataDict['employee_name'] = employee_full_name
                        else:
                            raise ValidationError(_("Employee - {0} doesn't exist.".format(value)))
                    elif key == 'Designation':
                        if value:
                            dataDict['employee_designation'] = value
                        else:
                            dataDict['employee_designation'] = empObj.designation
                    elif key == 'Employee Name':
                        pass
                    elif key == 'Date Of Joining':
                        pass
                    elif key == 'Location':
                        if value:
                            dataDict['employee_location'] = value
                        else:
                            dataDict['employee_location'] = empObj.work_location
                    elif key == 'Type':
                        if value:
                            dataDict['type'] = value
                        else:
                            dataDict['type'] = 'Offer Letter'
                    elif key == 'Template Name':
                        if value:
                            incrementLetterTemplate = self.env['email.template'].search([('name', '=', value)])
                            if incrementLetterTemplate:
                                dataDict['template_id'] = incrementLetterTemplate.id
                            else:
                                incrementLetterTemplate = self.env['email.template'].search([('name', '=', 'Increment Letter')])
                                dataDict['template_id'] = incrementLetterTemplate.id
                        else:
                            incrementLetterTemplate = self.env['email.template'].search([('name', '=', 'Increment Letter')])
                            dataDict['template_id'] = incrementLetterTemplate.id
                    elif key == 'Effective Date':
                        if value:
                            dataDict['effective_date'] = xlrd.xldate.xldate_as_datetime(value, wbk.datemode)
                        else:
                            dataDict['effective_date'] = date(date.today().year, date.today().month + 1, 1)
                    elif key != 'CTC' and key != 'Total Experience' and key != 'Past Experience' and key != 'Current Experience':
                        increment_components_obj = self.env['increment.letter.components'].search([('name', '=', key)])
                        if increment_components_obj:
                            incrementFinalDatList.append({'payslip_component': [increment_components_obj.id, increment_components_obj.name, increment_components_obj.sequence], 'type_of_salary_credited': increment_components_obj.payment_type, 'amount': float(value) if value else 0.00})
                            if value and 'notes' in increment_components_obj and increment_components_obj['notes']:
                                noticeFinalDatList.append({'class': increment_components_obj.name.lower().replace(" ", "_") + '_notes', 'value': increment_components_obj.notes})
                        if value:
                            dataDict['x_' + self.env.user.company_id.alias_name.lower() + '_' + key.lower().replace(" ", "_")] = float(value)
                        else:
                            dataDict['x_' + self.env.user.company_id.alias_name.lower() + '_' + key.lower().replace(" ", "_")] = 0.00
                            # col_exists = sql.column_exists(cr, 'employee_increment_letter_data', 'x_'+key.lower().replace(" ", "_"))  
                            # if not col_exists:  
                            #     increment_components_obj = self.env['increment.letter.components'].search([('display_name','=',key)])  
                            #     if increment_components_obj and increment_components_obj.paytment_type == 'Monthly':  
                            #         if value == 0 or value =='0' or value != '' or value == 0.0:  
                            #             monthlyDataDict.update({key: value})  
                            #     elif increment_components_obj and increment_components_obj.paytment_type != 'Monthly':  
                            #         if value == 0 or value =='0' or value != '' or value == 0.0:  
                            #             yearlyDataDict.update({key: value})  
                            # else:  
                            #     dataDict['x_'+key.lower().replace(" ", "_")] = float(value)
                dataDict['increment_component_data'] = incrementFinalDatList
                dataDict['notice'] = noticeFinalDatList
                dataDict['fiscalyear_id'] = int(data['fiscal_year_id'])
                # dataDict['monthly_data'] = json.dumps(monthlyDataDict)
                # dataDict['yearly_data'] = json.dumps(yearlyDataDict)
                if docSignObj:
                    dataDict['document_signature'] = docSignObj.signature
                dataDict['active'] = False
                # empIncrementLetterObj = employee_increment_letter_model.search([('fiscalyear_id','=',int(data['fiscal_year_id'])),('employee_id','=',dataDict['employee_id'])])
                # if empIncrementLetterObj:
                # if not empIncrementLetterObj.status == 'Approved':
                #   empIncrementLetterObj.active = False
                self.env['employee.increment.letter.data'].create(dataDict)
        except Exception as e:
            logging.info(traceback.format_exc())
        return True

    def secure_pdf(self, document, Passwd):
        writer = PdfFileWriter()
        reader = PdfFileReader(BytesIO(document), strict=False)
        for page in range(0, reader.getNumPages()):
            writer.addPage(reader.getPage(page))
        writer.encrypt(Passwd)
        with BytesIO() as _buffer:
            writer.write(_buffer)
            return _buffer.getvalue()

    @api.model
    def download_increment_letters_file(self, data, encrypt=False):
        cr = self._cr
        mail_corres_obj = self.env['employee.mail.correspondence']
        context = dict(self.env.context)
        options = {'page-size': 'Letter', 'margin-top': '0.75in', 'margin-right': '0.75in', 'margin-bottom': '0.75in', 'margin-left': '0.75in', 'encoding': "UTF-8", 'no-outline': None}
        pdf_list = []
        for incrementLetterId in data:
            dataObj = {}
            incrementLetterObj = self.env['employee.increment.letter.data'].with_context(active_test=False).browse(incrementLetterId)
            incrementLetterTemplate = incrementLetterObj.template_id
            if not incrementLetterTemplate:
                incrementLetterTemplate = self.env['email.template'].search([('name', '=', 'Increment Letter')])
            email_body = incrementLetterTemplate.email_body
            incrementLetterTemplateName = incrementLetterTemplate.name
            dataObj.update({'empObj': incrementLetterObj.employee_id, 'incrementObj': incrementLetterObj})
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, incrementLetterTemplateName)
            email_body = "<meta charset='UTF-8'/><div style='font-family: Calibri !important;'>" + email_body + "</div>"
            email_body = email_body.replace("&nbsp;", ' ')
            # header_node = etree.Element('div', id='minimal_layout_report_headers')
            # header = (layout_sections or layout)._render(dict(subst=True, body=lxml.html.tostring(header_node), base_url=base_url))
            # logging.info(email_body)
            specific_paperformat_args = {'page-size': 'Letter', 'margin-top': '0.75in', 'margin-right': '2in', 'margin-bottom': '0.75in', 'margin-left': '2in', 'encoding': "UTF-8", 'no-outline': None}
            pdf_content = self.env['ir.actions.report']._run_wkhtmltopdf([email_body.encode()], landscape=context.get('landscape'), specific_paperformat_args=specific_paperformat_args, set_viewport_size=context.get('set_viewport_size'), )
            pdf_list.append(pdf_content)
            merged_pdfs = merge_pdf(pdf_list)
            period_code = incrementLetterObj.fiscalyear_id.code
            if incrementLetterObj.employee_id.middle_name and incrementLetterObj.employee_id.last_name:
                employee_full_name = incrementLetterObj.employee_id.first_name + '_' + incrementLetterObj.employee_id.middle_name + '_' + incrementLetterObj.employee_id.last_name
            elif incrementLetterObj.employee_id.last_name:
                employee_full_name = incrementLetterObj.employee_id.first_name + '_' + incrementLetterObj.employee_id.last_name
            else:
                employee_full_name = incrementLetterObj.employee_id.first_name
            if self.env.user.has_group('hr_xploria.group_hr_xploria_employee') or encrypt:
                pdf_password = employee_full_name.replace("_", "")[:4].upper() + str(incrementLetterObj.employee_id.date_of_birth.year)
                merged_pdfs = self.secure_pdf(merged_pdfs, pdf_password)
            if len(data) > 1:
                return {'filecontent': base64.b64encode(merged_pdfs), 'filename': "Increment Letters.pdf"}
            else:
                return {'filecontent': base64.b64encode(merged_pdfs), 'filename': employee_full_name + "_Increment_Letter_" + str(period_code).upper() + ".pdf"}  # +"_"+str(month).upper()+"_"+str(year)
        return True

    @api.model
    def download_employee_increment_letter_template(self, data=None):
        cr = self._cr
        file_data = BytesIO()
        where_query = ''
        if data:
            if 'fiscal_year_id' in data and data['fiscal_year_id'] and data['fiscal_year_id'] != 'null':
                where_query = 'AND eild.fiscalyear_id = {0}'.format(data['fiscal_year_id'])
        wbk = xlsxwriter.Workbook(file_data, {'default_date_format': 'dd/mm/yyyy'})
        sheet1 = wbk.add_worksheet("Increment Letter")
        sheet1.show_grid = False
        cr.execute(""" SELECT name, payment_type FROM increment_letter_components
                WHERE company_id = {0}
                ORDER BY create_date asc;""".format(self.env.user.company_id.id))
        increment_letter_components = cr.fetchall()

        cr.execute("""SELECT DISTINCT ep.employee_internal_id, 
            CONCAT_WS(' ',first_name, middle_name, last_name) as employee_name,ep.date_of_joining,
            eild.effective_date, 'Increment Letter', 'Increment Letter', 
            ep.designation, ep.work_location, ff.total_exp, ff.current_exp, ff.past_exp,
            eild.increment_component_data
            FROM employee_profile ep
            LEFT JOIN employee_increment_letter_data eild ON eild.employee_id = ep.id AND eild.is_current_salary_structure = true
            LEFT JOIN (SELECT 
            CONCAT(
            COALESCE((final_query.age)::int/365,0), ' Year(s) ',
            MOD(COALESCE(final_query.months,0)::int,12), ' Month(s) '
            ) past_exp, 
            
            CONCAT(
            ((now() at time zone '{1}')::date-epi.date_of_joining)::int/365, ' Year(s) ',
            MOD(((EXTRACT(YEAR FROM (now() at time zone '{1}')::date) - EXTRACT(YEAR FROM epi.date_of_joining)) * 12 
            + EXTRACT(MONTH FROM (now() at time zone '{1}')::date) - EXTRACT(MONTH FROM epi.date_of_joining))::int,12), ' Month(s) '
            ) current_exp,
            
            CONCAT(
            ((COALESCE(final_query.months,0) + (EXTRACT(YEAR FROM (now() at time zone '{1}')::date) - EXTRACT(YEAR FROM epi.date_of_joining)) * 12 
            + EXTRACT(MONTH FROM (now() at time zone '{1}')::date) - EXTRACT(MONTH FROM epi.date_of_joining))::int/12)::int::text, ' Year(s) ',
            
            MOD((COALESCE(final_query.months,0) + (EXTRACT(YEAR FROM (now() at time zone '{1}')::date) - EXTRACT(YEAR FROM epi.date_of_joining)) * 12 
            + EXTRACT(MONTH FROM (now() at time zone '{1}')::date) - EXTRACT(MONTH FROM epi.date_of_joining))::int,12)::int::text , ' Month(s) '
            
            
            ) total_exp, epi.id as employee_id
            FROM 
            (SELECT SUM(end_date-start_date) as age, SUM((EXTRACT(YEAR FROM end_date) - EXTRACT(YEAR FROM start_date)) * 12 
            + EXTRACT(MONTH FROM end_date) - EXTRACT(MONTH FROM start_date)) as months, employee_id
            FROM employee_employment_details eedi
            GROUP BY employee_id)final_query
            RIGHT JOIN employee_profile epi ON epi.id = final_query.employee_id
            )ff ON ff.employee_id = ep.id
            WHERE ep.is_active = true
            AND ep.company_id = {0} """.format(self.env.user.company_id.id, self.env.user.partner_id.tz) + where_query + """
            -- AND eild.is_current_salary_structure = true
            ORDER BY ep.employee_internal_id ASC;
        """)
        existing_employee_data = cr.fetchall()
        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_no_border_dict = {'border': 0, 'text_wrap': True, 'valign': 'vleft'}
        number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 0}
        # date_format = {'num_format': 'dd/mm/yy'}

        header_format = wbk.add_format(headers_style_dict_center)
        normal_style = wbk.add_format(normal_no_border_dict)
        number_style = wbk.add_format(number_dict)
        # date_format = wbk.add_format(date_format)

        number_style.num_format = '##,##,##,##,##,###0.00'

        col_start = 0
        col_num = 11

        sheet1.write(col_start, 0, "Employee ID", header_format)
        sheet1.write(col_start, 1, "Employee Name", header_format)
        sheet1.write(col_start, 2, "Date Of Joining", header_format)
        sheet1.write(col_start, 3, "Effective Date", header_format)
        sheet1.write(col_start, 4, "Template Name", header_format)
        sheet1.write(col_start, 5, "Type", header_format)
        sheet1.write(col_start, 6, "Designation", header_format)
        sheet1.write(col_start, 7, "Location", header_format)

        sheet1.write(col_start, 8, "Total Experience", header_format)
        sheet1.write(col_start, 9, "Current Experience", header_format)
        sheet1.write(col_start, 10, "Past Experience", header_format)

        sheet1.set_column(0, 11 + len(increment_letter_components), 25)

        for component in increment_letter_components:
            sheet1.write(col_start, col_num, component[0], header_format)
            col_num += 1
        sheet1.write(col_start, col_num, "CTC", header_format)

        s3 = 1
        ctc_col = 11 + len(increment_letter_components)
        for empData in existing_employee_data:
            for index, cellvalue in enumerate(empData):
                ctc_total = 0.0
                cellvalue = cellvalue if cellvalue else ''
                if cellvalue:
                    if index < 11:
                        if index == 2:
                            cellvalue = cellvalue.strftime('%d/%m/%Y')
                            sheet1.write(s3, index, cellvalue)
                        if index != 3:
                            sheet1.write(s3, index, cellvalue, normal_style)
                        else:
                            sheet1.write(s3, index, cellvalue)
                    else:
                        cellvalue = json.loads(cellvalue.replace("'", '"'))
                        for component in increment_letter_components:
                            non_existing_component = ''
                            payslip_components_ls = [cellval['payslip_component'][1] for cellval in cellvalue if 'payslip_component' in cellval]
                            for cellval in cellvalue:
                                if component[0] not in payslip_components_ls:
                                    non_existing_component = component[0]
                                if non_existing_component != component[0] or not non_existing_component:
                                    if component[0] == cellval['payslip_component'][1]:
                                        if cellval['amount']:
                                            if component[1] == 'Monthly':
                                                ctc_total += (float(cellval['amount']) * 12)
                                            else:
                                                ctc_total += float(cellval['amount'])
                                            sheet1.write(s3, index, float(cellval['amount']), number_style)
                                            index += 1
                                        else:
                                            sheet1.write(s3, index, '', number_style)
                                            index += 1
                                else:
                                    sheet1.write(s3, index, '', number_style)
                                    index += 1
                                    break
                else:
                    sheet1.write(s3, index, '', number_style)
                    index += 1
            sheet1.write(s3, ctc_col, float(ctc_total), number_style)
            s3 = s3 + 1

        wbk.close()
        # advice = ('Save this document to a .xlsx file.')
        out = file_data.getvalue()
        return base64.encodestring(out)

    @api.model
    def get_employee_increment_letter_data(self, data):
        base64_password = data['password']
        base64_bytes = base64_password.encode()
        password_bytes = base64.b64decode(base64_bytes)
        password = password_bytes.decode()
        password = urllib.parse.unquote(password)
        self.env['res.users']._check_credentials(password, {'interactive': False})
        increment_letter_data = self.env['employee.increment.letter.data'].with_context(active_test=False).search_read([('employee_id', '=', data['employee_id']), ('status', '=', 'Approved')])
        return increment_letter_data

    @api.model
    def get_employees_increment_letter_data(self, data):
        cr = self._cr
        uid = self.env.uid
        global_search = {}
        queryCondition = ''
        queryOrder = ""
        if not data: data = {}
        fiscalYearObj = self.env['account.fiscalyear'].get_current_fiscalyear(exception=False)
        # fiscalYearObj = self.env['account.fiscalyear'].search([('code','=',str(date.today().year)[-2:]+'-'+str(date.today().year+1)[-2:])])
        query = """
            SELECT efd.id, ep.employee_internal_id ,CONCAT_WS(' ',first_name, middle_name, last_name) as employee_name, af.code month_year,''
            FROM employee_increment_letter_data efd
            JOIN employee_profile ep ON ep.id = efd.employee_id
            JOIN account_fiscalyear af ON af.id = efd.fiscalyear_id
            WHERE 1 = 1 AND efd.type= 'Increment Letter'  
        """
        query = query + ' %(where)s'
        seach_data = self.env['employee.increment.letter.data'].with_context(active_test=False)._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(seach_data, int) and not isinstance(seach_data, list):
            from_clause, where_clause, where_clause_params = seach_data.get_sql()
            where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause, 'efd')
            where_clause = "and " + where_clause if where_clause else where_clause
            if where_clause_params and where_clause_params[0] and not isinstance(where_clause_params[0], int):
                if isinstance(where_clause_params[0], int):
                    where_clause_params = where_clause_params[0]
                else:
                    where_clause_params = where_clause_params[0][0]
                where_clause = where_clause.replace('IN %s', '= %s')
                query = query % {'where': prefix_term('', where_clause)}
                query = query % where_clause_params
            else:
                query = query % {'where': prefix_term('', where_clause)}
                query = query % tuple(where_clause_params)
        if 'search' in data:
            search_dict = data['search']
            if re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) > 1:
                queryCondition = ''
                filter_dict = literal_eval(search_dict)
                if 'global_search_value' in filter_dict and filter_dict['global_search_value']:
                    queryCondition += '''
                        AND(CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name)::text ilike '%s'
                            OR CONCAT_WS(' ', ep.first_name, ep.last_name)::text ilike '%s'
                            OR ep.employee_internal_id::text ilike '%s'
                            OR af.code::text ilike '%s'
                        ) 
                    ''' % ('%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%')
                if 'fiscalyear_id' in filter_dict and filter_dict['fiscalyear_id']:
                    queryCondition += ''' and efd.fiscalyear_id = %s''' % (filter_dict['fiscalyear_id'])
                if 'status_filter' in filter_dict:
                    queryCondition += ''' and efd.status in ('%s') ''' % (filter_dict['status_filter'])
                else:
                    queryCondition += ''' and efd.status = 'Initiated' '''
        else:
            queryCondition += ''' and efd.status = 'Initiated' '''
            if fiscalYearObj:
                queryCondition += ''' and efd.fiscalyear_id = %s ''' % (fiscalYearObj.id)
        if data['length'] == -1:
            queryOrder = ''' ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        # logging.info(query+queryCondition+queryOrder)
        data = self.execute_tree_view(query, queryCondition, queryOrder)
        if fiscalYearObj:
            data['default_fiscal_year'] = [fiscalYearObj.id, fiscalYearObj.code]
        return data

    @api.model
    def execute_tree_view(self, query, queryCondition, queryOrder):
        """
        """
        cr = self.env.cr
        result = {}
        cr.execute('''select count(*) from (''' + query + queryCondition + ''')main''')
        count = cr.fetchone()
        cr.execute(query + queryCondition + queryOrder)
        data = cr.fetchall()
        result = {'count': count and count[0], 'data': data}
        return result

    @api.model
    def approve_increment_letter_data(self, data):
        cr = self._cr
        for dataid in data:
            increment_letters_obj = self.env['employee.increment.letter.data'].with_context(active_test=False).browse(dataid)
            # employee_Obj = self.env['employee.profile'].search([('id', '=', increment_letters_obj.employee_id.id)])
            incremenet_letter_data_obj = self.env['employee.increment.letter.data'].with_context(active_test=False).search([('fiscalyear_id', '=', increment_letters_obj.fiscalyear_id.id), ('employee_id', '=', increment_letters_obj.employee_id.id), ('id', '!=', dataid)])
            if incremenet_letter_data_obj:
                incremenet_letter_data_obj.active = False
            # if employee_Obj:
            #     employee_Obj.designation = increment_letters_obj.employee_designation if increment_letters_obj.employee_designation else employee_Obj.designation
            #     employee_Obj.work_location = increment_letters_obj.employee_location if increment_letters_obj.employee_location else employee_Obj.work_location
            increment_letters_obj.write({'status': 'Approved', 'active': True, 'approved_date': datetime.datetime.now()})
        self.send_increment_letter_email(data)
        return True

    @api.model
    def send_increment_letter_email(self, incrementletterids):
        # dataObj = {}
        mail_corres_obj = self.env['employee.mail.correspondence']
        # logging.info(incrementletterids)
        for incrementletterid in incrementletterids:
            incrementletterobj = self.env['employee.increment.letter.data'].browse(incrementletterid)
            dataObj = {}
            dataObj.update({'empObj': incrementletterobj.employee_id, 'incrementObj': incrementletterobj})
            if incrementletterobj.employee_id.is_active == True:
                if incrementletterobj.employee_id.status == 'Approved':
                    employee_incletter_approval_template = self.env['email.template'].search_read([('name', '=', 'Employee Increment Letter Approved')], ['email_subject', 'email_body'])
                    # logging.info(employee_incletter_approval_template)
                    if employee_incletter_approval_template and employee_incletter_approval_template[0]:
                        email_body = employee_incletter_approval_template[0]['email_body']
                        email_subject = employee_incletter_approval_template[0]['email_subject']
                        email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Employee Increment Letter Approved')
                        email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Employee Increment Letter Approved')
                        employeeEmailObj = mail_corres_obj.send_automated_email(email_subject, email_body, incrementletterobj.employee_id.email, '', incrementletterobj.employee_id, trackAudit=False)
                    else:
                        logging.info('Configure Email Template name as - "Employee Increment Letter Approved"')
            else:
                if incrementletterobj.employee_id.personal_email:
                    employee_incletter_approval_template = self.env['email.template'].search_read([('name', '=', 'Employee Increment Letter Approved - Inactive Employees')], ['email_subject', 'email_body'])
                    logging.info(employee_incletter_approval_template)
                    if employee_incletter_approval_template and employee_incletter_approval_template[0]:
                        email_body = employee_incletter_approval_template[0]['email_body']
                        email_subject = employee_incletter_approval_template[0]['email_subject']
                        email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Employee Increment Letter Approved - Inactive Employees')
                        email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Employee Increment Letter Approved - Inactive Employees')
                        incrementLetterContent = self.download_increment_letters_file([incrementletterobj.id], encrypt=True)
                        attachmentList = [{'file_name': incrementLetterContent['filename'], 'data': incrementLetterContent['filecontent']}]
                        employeeEmailObj = mail_corres_obj.send_automated_email(email_subject, email_body, incrementletterobj.employee_id.email, '', incrementletterobj.employee_id, trackAudit=False, attachmentList=attachmentList)
                    else:
                        logging.info('Configure Email Template name as - "Employee Increment Letter Approved - Inactive Employees"')
        return True

    def update_employees_increment_letter_cron(self):
        cr = self._cr
        cr.execute("""SELECT id
        FROM employee_increment_letter_data
        WHERE effective_date <= current_date
        AND active = true AND status = 'Approved'  AND is_current_salary_structure = False;""")
        incrementLetterIds = cr.fetchall()
        for dataid in incrementLetterIds:
            increment_letters_obj = self.env['employee.increment.letter.data'].with_context(active_test=False).browse(dataid)
            increment_letters_obj.write({'is_current_salary_structure': True})
            employee_Obj = self.env['employee.profile'].search([('id', '=', increment_letters_obj.employee_id.id)])
            if employee_Obj:
                employee_Obj.designation = increment_letters_obj.employee_designation if increment_letters_obj.employee_designation else employee_Obj.designation
                employee_Obj.work_location = increment_letters_obj.employee_location if increment_letters_obj.employee_location else employee_Obj.work_location
        return True

    # @api.model
    # def get_employee_increment_letter_data(self, data):
    #     base64_password = data['password']
    #     base64_bytes = base64_password.encode()
    #     password_bytes = base64.b64decode(base64_bytes)
    #     password = password_bytes.decode()
    #     self.env['res.users']._check_credentials(password, {'interactive': False})
    #     payslip_data = self.env['employee.increment.letter.data'].with_context(active_test=False).search_read([('employee_id','=',data['employee_id']),('status','=','Approved')], fields=['fiscalyear_id','id'])
    #     return payslip_data
