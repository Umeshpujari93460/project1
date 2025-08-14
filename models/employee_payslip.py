# -*- coding: utf-8 -*-
from odoo import api, fields, models, _, tools
import logging
import calendar
from itertools import zip_longest
import urllib.parse
import base64
import json
from io import BytesIO
from odoo.exceptions import ValidationError, AccessError
from odoo.http import request, Response
import xlsxwriter
import xlrd
import pdfkit
from odoo.tools.pdf import merge_pdf
import platform
import os
from PyPDF2 import PdfFileWriter, PdfFileReader
from ast import literal_eval
import re
import traceback

abbr_to_month = {name: num for num, name in enumerate(calendar.month_abbr) if num}


class employee_payslip_data(models.Model):
    _name = 'employee.payslip.data'
    _description = "Employee Payslip Data"
    
    employee_id = fields.Many2one("employee.profile", "Employee", required = True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    # payslip_id = fields.Many2one("payslip.components")
    employee_name = fields.Char("Employee Name")
    fiscalyear_id = fields.Many2one("account.fiscalyear", required=True, index=True)
    fiscalperiod_id = fields.Many2one("account.period", required=True, index=True)
    # payslip_data = fields.Float("Payslip Value")
    employee_designation = fields.Char("Employee Designation")
    universal_account_number = fields.Char("Universal Account Number")
    pf_account_number = fields.Char("PF Account Number")
    employee_location = fields.Char("Employee Location")
    no_of_working_days = fields.Float("No of Working Days")
    no_of_days_present = fields.Float("No of Days Present")
    employee_bank_name = fields.Char("Employee Bank Name")
    employee_bank_ifsc_code = fields.Char("Employee Bank IFSC Code") 
    employee_bank_acc_number = fields.Char("Employee Bank Account Number")
    deductions_data = fields.Text("Deductions Data")
    earnings_data = fields.Text("Earnings Data")
    tax_exemptions_data = fields.Text("Tax Exemptions Data")
    tax_deductions_data = fields.Text("Tax Deductions Data")
    status = fields.Selection([('Initiated', 'Initiated'), ('Approved', 'Approved'), ('Rejected', 'Rejected')], default='Initiated')
    scheme_opted = fields.Selection([('New', 'New'), ('Old', 'Old')], "Scheme Opted")
    template_id = fields.Many2one("email.template", "Payslip Template", ondelete='restrict', index=True)

    @api.model
    def get_employee_appraisal_data(self, data):
        cr = self._cr
        employeeTaxObj = []
        base64_password = data['password']
        base64_bytes = base64_password.encode()
        password_bytes = base64.b64decode(base64_bytes)
        password = password_bytes.decode()
        password = urllib.parse.unquote(password)
        self.env['res.users']._check_credentials(password, {'interactive': False})
        fiscalyearObj = self.env['account.fiscalyear'].get_current_fiscalyear(exception=False)
        total_tax_exemptions = 0
        total_tax_deductions = 0
        total_tax_payable = 0
        ytdTDS = {'TDS': 0.00}
        tax_exemptions_deductions_body = ''
        if fiscalyearObj:
            empObj = self.env['employee.profile'].browse(data['employee_id'])
            employeeTaxObj = self.env['employee.tax.declarations.data'].search([('fiscalyear_id', '=', fiscalyearObj.id), ('employee_id', '=', data['employee_id']), ('is_active', '=', True)])
            if employeeTaxObj:
                employeeTaxObj = employeeTaxObj[0]
                payslipTaxExemptions = json.loads(employeeTaxObj.exemptions_data)
                payslipTaxDeductions = json.loads(employeeTaxObj.deductions_data)
                cr.execute("""
                    select json_object_agg(key, sum) as ytd_earnings_data
                    from (
                    select key, sum(value::float)
                    from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, 
                    epd.earnings_data::json
                    FROM employee_payslip_data epd
                    WHERE epd.employee_id = {0}
                    AND epd.status = 'Approved'
                    AND epd.fiscalyear_id = {1}
                    ) final_subquery ) final_query
                    cross join json_each_text(deductions_data)
                    JOIN payslip_components epc ON epc.name = key AND key = 'TDS' AND epc.company_id = {2}
                    group by key, epc.sequence
                    ORDER BY epc.sequence    
                    ) s;
                """.format(empObj.id, fiscalyearObj.id, self.env.user.company_id.id))
                ytdTDSObj = cr.fetchone()
                if ytdTDSObj and ytdTDSObj[0]:
                    ytdTDS = ytdTDSObj[0]
                for exemptions, deductions in zip_longest(payslipTaxExemptions.items(), payslipTaxDeductions.items()):
                    tax_exemptions_deductions_body_row = ''' <tr class="border-black" style="border:1px solid #000;font-family:Times New Roman, Times, serif;line-height: 5px;font-size: 12px;"> '''
                    if exemptions != None:
                        if 'display_none' not in exemptions[0]:
                            tax_exemptions_deductions_body_row += '''
                                            <td class="text-left">{0}</td>
                                            <td style="display:flex;">
                                              <div >[[CURRENCY_SYMBOL]]</div> &nbsp; 
                                              <div >{1}</div>
                                            </td>
                                    '''.format(exemptions[0], self.env['employee.mail.correspondence'].format_money_value(exemptions[1]) if exemptions[1] else '-')
                            total_tax_exemptions = total_tax_exemptions + (exemptions[1] if exemptions[1] else 0.0)
                    else:
                        tax_exemptions_deductions_body_row += '''<td></td><td></td>'''
                        if 'Total Tax Payable' in exemptions[0]:
                            total_tax_payable = exemptions[1]
                    if deductions != None:
                        if 'display_none' not in deductions[0]:
                            tax_exemptions_deductions_body_row += '''
                                            <td class="text-left">{0}</td>
                                            <td style="display:flex;">
                                              <div >[[CURRENCY_SYMBOL]]</div> &nbsp; 
                                              <div >{1}</div>
                                            </td>
                                    '''.format(deductions[0], self.env['employee.mail.correspondence'].format_money_value(deductions[1]) if deductions[1] else '-')
                            total_tax_deductions = total_tax_deductions + (deductions[1] if deductions[1] else 0.0)
                    else:
                        tax_exemptions_deductions_body_row += '''<td></td><td></td>'''
                        if 'Total Tax Payable' in exemptions[0]:
                            total_tax_payable = exemptions[1]
                    tax_exemptions_deductions_body_row += '</tr>'
                    tax_exemptions_deductions_body += tax_exemptions_deductions_body_row
                tax_exemptions_deductions_body = tax_exemptions_deductions_body.replace('[[CURRENCY_SYMBOL]]', empObj.company_id.currency_id.symbol or '')
        payslip_data = self.env['employee.payslip.data'].search_read([('employee_id', '=', data['employee_id']), ('status', '=', 'Approved')], fields=['fiscalperiod_id', 'id'])
        tax_to_be_paid = (empObj.company_id.currency_id.symbol or '') + ' ' + self.env['employee.mail.correspondence'].format_money_value(str(total_tax_payable - ytdTDS['TDS']))
        total_tax_payable = (empObj.company_id.currency_id.symbol or '') + ' ' + self.env['employee.mail.correspondence'].format_money_value(str(total_tax_payable))
        if 'TDS' in ytdTDS:
            ytdTDS['TDS'] = (empObj.company_id.currency_id.symbol or '') + ' ' + self.env['employee.mail.correspondence'].format_money_value(str(ytdTDS['TDS']))
        return {"payslip_data": payslip_data, "employeeTaxObj": tax_exemptions_deductions_body, "scheme_opted": employeeTaxObj.scheme_opted, "total_tax_payable": total_tax_payable, "ytdTDS": ytdTDS, "tax_to_be_paid": tax_to_be_paid}

    @api.model
    def get_report_view_form_id(self):
        action_obj = self.env['ir.actions.client'].sudo().search([('tag', '=', 'hrms.employees.payslip.reports.view'), ('context', '=', '{}')])
        return action_obj.id

    @api.model
    def get_employee_payslip_data(self, data):
        cr = self._cr
        employeeTaxObj  = []
        base64_password = data['password']
        base64_bytes = base64_password.encode()
        password_bytes = base64.b64decode(base64_bytes)
        password = password_bytes.decode()
        password = urllib.parse.unquote(password)
        self.env['res.users']._check_credentials(password, {'interactive': False})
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
    def get_pf_summary(self, employee_id):
        cr=request.env.cr
        data_fields = ['month_year','amount']
        query = """select  ep.name as month_year,
                CONCAT(rs.symbol, ' ', (ed.deductions_data::jsonb)->'Provident Fund') as amount 
                from employee_payslip_data as ed 
                inner  join account_period as ep on ed.fiscalperiod_id = ep.id
                LEFT JOIN res_currency rs ON rs.name = 'INR'
                where employee_id = {0} and (ed.deductions_data::jsonb)->'Provident Fund' is not NULL
                """.format(employee_id)
        cr.execute(query)
        employee_pf_summary_obj = cr.dictfetchall()
        for i in employee_pf_summary_obj:
            i['month_year'] = i['month_year']
            i['amount'] = i['amount'][0:2] + self.env['employee.mail.correspondence'].format_money_value(float(i['amount'][2:]))

        return {"data": employee_pf_summary_obj, 'keys': data_fields}

    @api.model
    def download_payslips_file(self, data, encrypt=False, save=False):
        cr = self._cr
        mail_corres_obj = self.env['employee.mail.correspondence']
        # payslipObj = []
        payslip_template = []
        for payslipId in data:
            payslipObj = self.env['employee.payslip.data'].browse(payslipId)
            if not payslipObj.template_id:
                if payslipObj.employee_id.employee_type_id.name == 'External Consultant':
                    payslip_template = self.env['email.template'].search_read([('name','=','External Consultant Payslip Format'), ('active', '=', True)],['email_subject','email_body','name'])
                else:
                    payslip_template = self.env['email.template'].search_read([('name','=','Payslip Format'), ('active', '=', True)],['email_subject','email_body','name'])
            else:
                payslip_template = payslipObj.template_id
        pdf_list = []
        context = dict(self.env.context)
        options = {
            'page-size': 'Letter',
            'margin-top': '0.75in',
            'margin-right': '0.75in',
            'margin-bottom': '0.75in',
            'margin-left': '0.75in',
            'encoding': "UTF-8",
            'no-outline': None
        }
        if payslip_template and payslip_template[0]:
            for payslipId in data:
                dataObj = {}
                email_body = payslip_template[0]['email_body']
                payslip_template_name = payslip_template[0]['name']
                payslipObj = self.env['employee.payslip.data'].browse(payslipId)
                ytdDetails = {}
                cr.execute('''
                    select json_object_agg(key, sum) as ytd_earnings_data
                    from (
                    select key, sum(value::float)
                    from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json
                    FROM employee_payslip_data epd
                    WHERE epd.employee_id = {0} AND epd.company_id = {2}
                    AND epd.fiscalyear_id = {3}
                    AND epd.fiscalperiod_id in (SELECT id FROM account_period WHERE account_period.fiscal_year_id = epd.fiscalyear_id
                    AND account_period.id <= {1})
                    ) final_subquery ) final_query
                    cross join json_each_text(earnings_data)
                    JOIN payslip_components epc ON epc.name = key AND epc.company_id = {2}
                    group by key, epc.sequence
                    ORDER BY epc.sequence    
                    ) s;
                '''.format(payslipObj.employee_id.id, payslipObj.fiscalperiod_id.id, self.env.user.company_id.id, payslipObj.fiscalyear_id.id))
                ytdEarningDetails = cr.dictfetchall()
                ytdEarningDetails = ytdEarningDetails[0]
                ytdEarningsDict = {}
                if 'ytd_earnings_data' in ytdEarningDetails and ytdEarningDetails['ytd_earnings_data']:
                    for key,value in ytdEarningDetails['ytd_earnings_data'].items():
                        if 'Arrears' in key:
                            main_component = key.replace('Arrears','').strip()
                            if main_component in ytdEarningsDict:
                                ytdEarningsDict[main_component] = ytdEarningDetails['ytd_earnings_data'][key] +ytdEarningDetails['ytd_earnings_data'][main_component]
                            else:
                                ytdEarningsDict[main_component] = ytdEarningDetails['ytd_earnings_data'][key] 
                        else:
                            if key in ytdEarningsDict:
                                ytdEarningsDict[key] = ytdEarningsDict[key] + ytdEarningDetails['ytd_earnings_data'][key]
                            else:    
                                ytdEarningsDict[key] = ytdEarningDetails['ytd_earnings_data'][key]
                            # ytdEarningsDict[key] = ytdEarningDetails['ytd_earnings_data'][key]
                ytdDetails['ytdEarningsDict'] = ytdEarningsDict
                cr.execute('''
                    select json_object_agg(key, sum) as ytd_deductions_data
                    from (
                    select key, sum(value::float)
                    from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json
                    FROM employee_payslip_data epd
                    WHERE epd.employee_id = {0} AND epd.company_id = {2}
                    AND epd.fiscalyear_id = {3}
                    AND epd.fiscalperiod_id in (SELECT id FROM account_period WHERE account_period.fiscal_year_id = epd.fiscalyear_id
                    AND account_period.id <= {1})
                    ) final_subquery ) final_query
                    cross join json_each_text(deductions_data)
                    JOIN payslip_components epc ON epc.name = key  AND epc.company_id = {2}
                    group by key, epc.sequence
                    ORDER BY epc.sequence   
                    ) s;
                '''.format(payslipObj.employee_id.id, payslipObj.fiscalperiod_id.id, self.env.user.company_id.id, payslipObj.fiscalyear_id.id))
                ytdDeductionsDetails = cr.dictfetchall()
                ytdDeductionsDetails = ytdDeductionsDetails[0]
                
                ytdDeductionsDict = {}
                if 'ytd_deductions_data' in ytdDeductionsDetails and ytdDeductionsDetails['ytd_deductions_data']:
                    for key,value in ytdDeductionsDetails['ytd_deductions_data'].items():
                        if 'Arrears' in key:
                            main_component = key.replace('Arrears', '').strip()
                            if main_component in ytdDeductionsDict:
                                ytdDeductionsDict[main_component] = ytdDeductionsDetails['ytd_deductions_data'][key] +ytdDeductionsDetails['ytd_deductions_data'][main_component]
                            else:
                                ytdDeductionsDict[main_component] = ytdDeductionsDetails['ytd_deductions_data'][key] 
                        else:
                            if key in ytdDeductionsDict:
                                ytdDeductionsDict[key] = ytdDeductionsDict[key] + ytdDeductionsDetails['ytd_deductions_data'][key]
                            else:    
                                ytdDeductionsDict[key] = ytdDeductionsDetails['ytd_deductions_data'][key]
                ytdDetails['ytdDeductionsDict'] = ytdDeductionsDict
                dataObj.update({'empObj': payslipObj.employee_id, 'payslipObj': payslipObj, 'ytdDetails':ytdDetails})
                email_body = mail_corres_obj.getEmailDataParsed(email_body or '',dataObj, payslip_template_name)
                if "Windows" in platform.system():
                    dir = os.path.dirname(__file__)
                    bin_path=tools.config['bin_path']
                    bin_path=bin_path.replace('\\','\\\\')
                    bin_path=bin_path.strip()+"\\\\wkhtmltopdf.exe"
                    path_wkthmltopdf = os.path.join(bin_path).encode('utf-8')                    
                    config = pdfkit.configuration(wkhtmltopdf=path_wkthmltopdf)                
                    pdf_content = pdfkit.from_string(email_body,options=options, configuration=config)
                else:
                    pdf_content = pdfkit.from_string(email_body,options=options)
                # f = open(output_file, "rb")
                # pdf_content = f.read() #base64.b64encode(f.read())
                # f.close()
                # os.remove(output_file)
                pdf_list.append(pdf_content)
            merged_pdfs = merge_pdf(pdf_list)
            period_code = payslipObj.fiscalperiod_id.code
            month = str(period_code.split("/")[0]) # abbr_to_month["{:02d}".format(int(period_code.split("/")[0]))]
            year = period_code.split("/")[1]
            if payslipObj.employee_id.middle_name and payslipObj.employee_id.last_name:
                employee_full_name = payslipObj.employee_id.first_name + '_' + payslipObj.employee_id.middle_name + '_' + payslipObj.employee_id.last_name
            elif payslipObj.employee_id.last_name:
                employee_full_name = payslipObj.employee_id.first_name + '_' + payslipObj.employee_id.last_name
            else:
                employee_full_name = payslipObj.employee_id.first_name

            if self.env.user.has_group('hr_xploria.group_hr_xploria_employee') or encrypt:
                try:
                    pdf_password = employee_full_name.replace("_","")[:4].upper() + str(payslipObj.employee_id.date_of_birth.year)
                    merged_pdfs = self.secure_pdf(merged_pdfs, pdf_password)
                except Exception as e:
                    logging.info("payslip PDF cannot be protected.")
                    logging.info(e)
                    logging.info(traceback.format_exc())

            if not save:
                if len(data) > 1:
                    return {'filecontent': base64.b64encode(merged_pdfs), 'filename':"Payslips.pdf"}
                else:
                    return {'filecontent': base64.b64encode(merged_pdfs), 'filename': employee_full_name+"_Payslip_"+str(month).upper()+"_"+str(year)+".pdf"}
            else:
                AttachId = self.env['attachment.data'].create({'file_data': base64.b64encode(merged_pdfs), 'model':'employee.payslip.data'})
                return {'filecontent':AttachId.id,'filename':"Payslips.pdf"}
        else:
            return {'error': True, 'error_message': 'Payslip Format Template Not Configured.'}
        return True
    
    @api.model
    def get_employees_payslip_data(self, data):
        cr = self._cr
        uid=self.env.uid
        global_search={}
        queryCondition=''
        queryOrder = ""
        if not data: data={}
        fiscalYearObj = self.env['account.fiscalyear'].get_current_fiscalyear(exception=False)
        # fiscalYearObj = self.env['account.fiscalyear'].search([('code','=',str(date.today().year)[-2:]+'-'+str(date.today().year+1)[-2:])])
        query = """
            SELECT epd.id, ep.employee_internal_id ,CONCAT_WS(' ',first_name, middle_name, last_name) as employee_name, ap.code month_year,''
            FROM employee_payslip_data epd
            JOIN employee_profile ep ON ep.id = epd.employee_id
            JOIN account_period ap ON ap.id = epd.fiscalperiod_id
            WHERE 1 = 1
        """
        query = query + ' %(where)s'
        seach_data = self.env['employee.payslip.data']._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(seach_data, int) and not isinstance(seach_data, list):
            from_clause, where_clause, where_clause_params = seach_data.get_sql()
            where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause,'epd')
            where_clause = "and "+where_clause if where_clause else where_clause
            if where_clause_params and where_clause_params[0] and not isinstance(where_clause_params[0], int):
                if isinstance(where_clause_params[0], int):
                    where_clause_params = where_clause_params[0]
                else:
                    where_clause_params = where_clause_params[0][0]
                where_clause = where_clause.replace('IN %s','= %s')
                query = query % {'where': prefix_term('', where_clause)}
                query = query % where_clause_params
            else:
                query = query % {'where': prefix_term('', where_clause)}
                query = query % tuple(where_clause_params)
        if 'search' in data:
            search_dict=data['search']
            if re.match(r'({).*(})$', search_dict)  and len(literal_eval(search_dict))>1:
                queryCondition=''
                filter_dict= literal_eval(search_dict)
                if 'global_search_value' in filter_dict and filter_dict['global_search_value']:
                    queryCondition += '''
                        AND(CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name)::text ilike '%s'
                            OR CONCAT_WS(' ', ep.first_name, ep.last_name)::text ilike '%s'
                            OR ep.employee_internal_id::text ilike '%s'
                            OR ap.code::text ilike '%s'
                        ) 
                    '''% ('%'+filter_dict['global_search_value']+'%','%'+filter_dict['global_search_value']+'%','%'+filter_dict['global_search_value']+'%','%'+filter_dict['global_search_value']+'%')
                if 'fiscalperiod_id' in filter_dict and filter_dict['fiscalperiod_id']:
                    queryCondition += ''' and epd.fiscalperiod_id = %s'''%(filter_dict['fiscalperiod_id'])
                if 'fiscalyear_id' in filter_dict and filter_dict['fiscalyear_id']:
                    queryCondition += ''' and epd.fiscalyear_id = %s'''%(filter_dict['fiscalyear_id'])
                if 'status_filter' in filter_dict:
                    queryCondition += ''' and epd.status in ('%s') ''' % (filter_dict['status_filter'])
                else:
                    queryCondition += ''' and epd.status = 'Initiated' '''
        else:
            queryCondition += ''' and epd.status = 'Initiated' '''
            if fiscalYearObj:
                queryCondition += ''' and epd.fiscalyear_id = %s '''%(fiscalYearObj.id)
        if data['length'] == -1:
            queryOrder=''' ORDER BY %s  OFFSET %s  ''' % (data['order'],data['start'])
        else:
            queryOrder=''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'],data['start'],data['length'])
        data = self.execute_tree_view(query,queryCondition,queryOrder)
        if fiscalYearObj:
            data['default_fiscal_year'] = [fiscalYearObj.id,fiscalYearObj.code]
        return data
    
    @api.model
    def execute_tree_view(self,query,queryCondition,queryOrder):
        """
        """
        cr=self.env.cr
        result = {}
        cr.execute('''select count(*) from ('''+query+queryCondition+''')main''')
        count = cr.fetchone()
        cr.execute(query+queryCondition+queryOrder) 
        data = cr.fetchall()
        result={'count':count and count[0],
                'data':data
                }
        return result
    
    @api.model
    def approve_payslip_data(self, data):
        # cr = self._cr
        payslips_obj = self.env['employee.payslip.data'].browse(data)
        payslips_obj.write({'status': 'Approved'})
        self.send_payslip_email(data)
        return True

    @api.model
    def delete_payslip_data(self, data):
        payslips_obj = self.env['employee.payslip.data'].browse(data)
        for payslip_obj in payslips_obj:
            if payslip_obj.status == 'Initiated':
                payslip_obj.unlink()
            else:
                raise ValidationError(_('Cannot delete approved payslips.'))
        return True

    @api.model
    def send_payslip_email(self, payslipids):
        dataObj = {}
        mail_corres_obj = self.env['employee.mail.correspondence']
        for payslipid in payslipids:
            payslipobj = self.env['employee.payslip.data'].browse(payslipid)
            dataObj = {}
            dataObj.update({'empObj': payslipobj.employee_id, 'payslipObj': payslipobj})
            if payslipobj.employee_id.is_active == True:
                if payslipobj.employee_id.status == 'Approved':
                    employee_payslip_approval_template = self.env['email.template'].search_read([('name','=','Employee Payslip Approved')],['email_subject','email_body'])
                    if employee_payslip_approval_template and employee_payslip_approval_template[0]:
                        email_body = employee_payslip_approval_template[0]['email_body']
                        email_subject = employee_payslip_approval_template[0]['email_subject']
                        email_body = mail_corres_obj.getEmailDataParsed(email_body or '',dataObj, 'Employee Payslip Approved')
                        email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '',dataObj, 'Employee Payslip Approved')
                        paySlipContent = self.download_payslips_file([payslipobj.id], encrypt=True)
                        employeeEmailObj = mail_corres_obj.send_automated_email(email_subject, email_body, payslipobj.employee_id.email, '', payslipobj.employee_id, trackAudit =False)
                    else:
                        logging.error('Configure Email Template name as - "Employee Payslip Approved"')
            else:
                if payslipobj.employee_id.personal_email:
                    employee_payslip_approval_template = self.env['email.template'].search_read([('name','=','Employee Payslip Approved - Inactive Employees')],['email_subject','email_body'])
                    if employee_payslip_approval_template and employee_payslip_approval_template[0]:
                        email_body = employee_payslip_approval_template[0]['email_body']
                        email_subject = employee_payslip_approval_template[0]['email_subject']
                        email_body = mail_corres_obj.getEmailDataParsed(email_body or '',dataObj, 'Employee Payslip Approved - Inactive Employees')
                        email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '',dataObj, 'Employee Payslip Approved - Inactive Employees')
                        paySlipContent = self.download_payslips_file([payslipobj.id], encrypt=True)
                        attachmentList = [{'file_name': paySlipContent['filename'], 'data': paySlipContent['filecontent']}]
                        employeeEmailObj = mail_corres_obj.send_automated_email(email_subject, email_body, payslipobj.employee_id.email, '', payslipobj.employee_id, trackAudit =False, attachmentList = attachmentList)
                    else:
                        logging.error('Configure Email Template name as - "Employee Payslip Approved - Inactive Employees"')
        return True

    @api.model
    def get_employees_payslip_report_data(self, data):
        report_data = []
        source_period_id = data['source_period_id']
        compare_with = data['compare_with']
        compare_period_ids = data['compare_period_ids']
        if compare_with == 'Payslips':
            report_data = self.get_payslip_comparison_report_data(source_period_id, compare_period_ids)
        else:
            report_data = self.get_payslip_component_comparison_report_data(source_period_id)
        return report_data

    @api.model
    def get_payslip_component_comparison_report_data(self, source_period_id):
        cr = self._cr
        payslip_components = []
        output_data = []
        increementLetterObjs = self.env['employee.increment.letter.data'].search_read([('company_id', '=', self.env.user.company_id.id), ('is_current_salary_structure', '=', True)], ['employee_id', 'increment_component_data'])
        for increementLetterObj in increementLetterObjs:
            temp_payslip_components = {}
            increment_component_data = json.loads(increementLetterObj['increment_component_data'].replace("'", '"'))
            increment_component_data = sorted(increment_component_data, key=lambda i: i['payslip_component'][2])
            temp_payslip_components['id'] = increementLetterObj['id']
            temp_payslip_components['employee_id'] = increementLetterObj['employee_id']
            temp_payslip_components['components_data'] = {}
            for increment_component in increment_component_data:
                increment_component['payslip_component'][1] = increment_component['payslip_component'][1].replace('Other Allowance', 'Other Allowances')
                if increment_component['type_of_salary_credited'] == 'Monthly':
                    temp_payslip_components['components_data'][increment_component['payslip_component'][1]] = float(increment_component['amount'])
                if increment_component['type_of_salary_credited'] == 'Quarterly':
                    temp_payslip_components['components_data'][increment_component['payslip_component'][1]] = float(increment_component['amount']) / 4
                if increment_component['type_of_salary_credited'] == 'Yearly':
                    temp_payslip_components['components_data'][increment_component['payslip_component'][1]] = float(increment_component['amount']) / 12
                if increment_component['type_of_salary_credited'] == 'Half Yearly':
                    temp_payslip_components['components_data'][increment_component['payslip_component'][1]] = float(increment_component['amount']) / 6
            payslip_components.append(temp_payslip_components)
        logging.info("payslip_components")
        logging.info(payslip_components)

        if source_period_id:
            select_query = """SELECT payslip_id, employee_id, period_name, jsonb_agg(json_build_object(name, component_value) ORDER BY sequence, name), employee_name, employee_internal_id, working_days
                FROM (
                (select employee_id, epc.name, COALESCE(value::float, 0.00) as component_value, final_query.name as period_name, payslip_id, epc.sequence, employee_name, employee_internal_id, working_days
                from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, ap.name, epd.employee_id, epd.id as payslip_id, CONCAT_WS(' ',first_name, middle_name, last_name) as employee_name, employee_internal_id
                , no_of_days_present/no_of_working_days as working_days
                FROM employee_payslip_data epd
                JOIN account_period ap ON ap.id = epd.fiscalperiod_id
                JOIN employee_profile ep ON ep.id = epd.employee_id
                WHERE ap.id = {0}
                ) final_subquery ) final_query
                cross join json_each_text(earnings_data)
                RIGHT JOIN payslip_components epc ON epc.name = key AND epc.company_id = {1}
                WHERE epc.is_earnings = true AND epc.company_id = {1}
                ORDER BY epc.sequence)
                
                UNION ALL
                
                (select employee_id, epc.name, COALESCE(value::float, 0.00) as component_value, final_query.name as period_name, payslip_id, epc.sequence, employee_name, employee_internal_id, working_days
                from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, ap.name, epd.employee_id, epd.id as payslip_id, CONCAT_WS(' ',first_name, middle_name, last_name) as employee_name, employee_internal_id
                , no_of_days_present/no_of_working_days as working_days
                FROM employee_payslip_data epd
                JOIN account_period ap ON ap.id = epd.fiscalperiod_id
                JOIN employee_profile ep ON ep.id = epd.employee_id
                WHERE ap.id = {0}
                ) final_subquery ) final_query
                cross join json_each_text(deductions_data) 
                RIGHT JOIN payslip_components epc ON epc.name = key AND epc.company_id = {1}
                WHERE epc.is_deduction = true AND epc.company_id = {1}
                ORDER BY epc.sequence)) aaaa
                WHERE employee_id is not null
                GROUP BY payslip_id, employee_id, period_name, employee_name, employee_internal_id, working_days
                ORDER BY employee_internal_id;""".format(int(source_period_id), self.env.user.company_id.id)
            logging.info(select_query)
            cr.execute(select_query)
            source_payslip_data = cr.fetchall()
            logging.info('Source query data')
            logging.info(source_payslip_data)
            for payslip_data in source_payslip_data:
                logging.info("payslip_data")
                logging.info(payslip_data)
                if payslip_data and payslip_data[0]:
                    temp_output_data = {}
                    temp_output_data['employee_id'] = payslip_data[1]
                    temp_output_data['employee_name'] = payslip_data[4] + ' - ' + payslip_data[5]
                    temp_output_data['payslip_id'] = payslip_data[0]
                    temp_output_data['data_changed'] = False
                    temp_output_data['components_changes'] = []
                    filtered_payslip_components = list(filter(lambda d: d['employee_id'][0] == payslip_data[1], payslip_components))
                    if filtered_payslip_components:
                        temp_output_data['is_payslip_found'] = True
                        for query_data_component in payslip_data[3]:
                            query_data_component_keys = list(query_data_component.keys())
                            for query_data_component_key in query_data_component_keys:
                                if query_data_component_key in filtered_payslip_components[0]['components_data'] and float(query_data_component[query_data_component_key]) != float(round(filtered_payslip_components[0]['components_data'][query_data_component_key] * payslip_data[6])):
                                    temp_output_data['data_changed'] = True
                                    temp_output_data['components_changes'].append(query_data_component_key)
                    else:
                        temp_output_data['is_payslip_found'] = False
                    output_data.append(temp_output_data)
                else:
                    return {'error': True, 'message': 'Payslip not found'}
            print("output_data", output_data)
        return {"output_data": output_data, "error": False}

    @api.model
    def get_payslip_comparison_report_data(self, source_period_id, compare_period_ids):
        cr = self._cr
        # header = ['Employee Name']
        header = []
        fiscal_period_ids = compare_period_ids.copy()
        fiscal_period_ids.append(source_period_id)
        fiscal_period_ids = [int(i) for i in fiscal_period_ids]
        select_query = """SELECT DISTINCT ON (ep.employee_internal_id) array[CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name, '-',ep.employee_internal_id)]"""

        # if source_period_id:
        #     select_query += """, ( SELECT COALESCE(( (SELECT SUM(component_value) FROM (
        #         select key as component, sum(value::float) as component_value, employee_id
        #         from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, epd.employee_id
        #         FROM employee_payslip_data epd
        #         WHERE epd.fiscalperiod_id = {0}
        #         AND epd.fiscalperiod_id in (SELECT id FROM account_period WHERE account_period.fiscal_year_id = epd.fiscalyear_id
        #         AND account_period.id = {0})
        #         ) final_subquery ) final_query
        #         cross join json_each_text(earnings_data)
        #         JOIN payslip_components epc ON epc.name = key AND epc.company_id = ep.company_id
        #         JOIN account_period ap ON ap.id = {0}
        #         WHERE employee_id = ep.id
        #         group by key, employee_id, epc.sequence
        #         ORDER BY epc.sequence)ff
        #         GROUP BY employee_id ) - (SELECT SUM(component_value) FROM (
        #         select key as component, sum(value::float) as component_value, employee_id
        #         from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, epd.employee_id
        #         FROM employee_payslip_data epd
        #         WHERE epd.fiscalperiod_id = {0}
        #         AND epd.fiscalperiod_id in (SELECT id FROM account_period WHERE account_period.fiscal_year_id = epd.fiscalyear_id
        #         AND account_period.id = {0})
        #         ) final_subquery ) final_query
        #         cross join json_each_text(deductions_data)
        #         JOIN payslip_components epc ON epc.name = key AND epc.company_id = ep.company_id
        #         JOIN account_period ap ON ap.id = {0}
        #         WHERE employee_id = ep.id
        #         group by key, employee_id, epc.sequence
        #         ORDER BY epc.sequence)ff
        #         GROUP BY employee_id) )::text, '-') ) """.format(int(source_period_id))
        #
        # if compare_period_ids:
        #     for compare_period_id in compare_period_ids:
        #         # period_name = self.env['account.period'].sudo().browse(fiscal_period_id).name
        #         select_query += """, ( SELECT COALESCE(( (SELECT SUM(component_value) FROM (
        #                         select key as component, sum(value::float) as component_value, employee_id
        #                         from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, epd.employee_id
        #                         FROM employee_payslip_data epd
        #                         WHERE epd.fiscalperiod_id = {0}
        #                         AND epd.fiscalperiod_id in (SELECT id FROM account_period WHERE account_period.fiscal_year_id = epd.fiscalyear_id
        #                         AND account_period.id = {0})
        #                         ) final_subquery ) final_query
        #                         cross join json_each_text(earnings_data)
        #                         JOIN payslip_components epc ON epc.name = key AND epc.company_id = ep.company_id
        #                         JOIN account_period ap ON ap.id = {0}
        #                         WHERE employee_id = ep.id
        #                         group by key, employee_id, epc.sequence
        #                         ORDER BY epc.sequence)ff
        #                         GROUP BY employee_id ) - (SELECT SUM(component_value) FROM (
        #                         select key as component, sum(value::float) as component_value, employee_id
        #                         from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, epd.employee_id
        #                         FROM employee_payslip_data epd
        #                         WHERE epd.fiscalperiod_id = {0}
        #                         AND epd.fiscalperiod_id in (SELECT id FROM account_period WHERE account_period.fiscal_year_id = epd.fiscalyear_id
        #                         AND account_period.id = {0})
        #                         ) final_subquery ) final_query
        #                         cross join json_each_text(deductions_data)
        #                         JOIN payslip_components epc ON epc.name = key AND epc.company_id = ep.company_id
        #                         JOIN account_period ap ON ap.id = {0}
        #                         WHERE employee_id = ep.id
        #                         group by key, employee_id, epc.sequence
        #                         ORDER BY epc.sequence)ff
        #                         GROUP BY employee_id) )::text, '-') ) """.format(int(compare_period_id))
        #     report_query = select_query + """ FROM employee_payslip_data epdd
        #         LEFT JOIN employee_profile ep ON ep.id = epdd.employee_id
        #         WHERE epdd.fiscalperiod_id in {0} AND epdd.company_id = {1}""".format(tuple(fiscal_period_ids), self.env.user.company_id.id)
        if source_period_id:
            source_period = self.env['account.period'].browse(int(source_period_id)).name
            header.append(source_period)
            select_query += """, ( SELECT
                array[id, component_value::text, rcs.symbol || to_char(component_value, 'FM9,99,99,990.00'), app_name] FROM (
                
                SELECT app.name as app_name, epddd.id::text , ( (SELECT SUM(component_value) FROM (
                select key as component, sum(value::float) as component_value, employee_id
                from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, epd.employee_id
                FROM employee_payslip_data epd
                WHERE epd.fiscalperiod_id = {0}
                AND epd.fiscalperiod_id in (SELECT id FROM account_period WHERE account_period.fiscal_year_id = epd.fiscalyear_id
                AND account_period.id = {0})
                ) final_subquery ) final_query
                cross join json_each_text(earnings_data)
                JOIN payslip_components epc ON epc.name = key AND epc.company_id = epddd.company_id
                JOIN account_period ap ON ap.id = {0}
                WHERE employee_id = epddd.employee_id
                group by key, employee_id, epc.sequence
                ORDER BY epc.sequence)ff
                GROUP BY employee_id ) - (SELECT SUM(component_value) FROM (
                select key as component, sum(value::float) as component_value, employee_id
                from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, epd.employee_id
                FROM employee_payslip_data epd
                WHERE epd.fiscalperiod_id = {0}
                AND epd.fiscalperiod_id in (SELECT id FROM account_period WHERE account_period.fiscal_year_id = epd.fiscalyear_id
                AND account_period.id = {0})
                ) final_subquery ) final_query
                cross join json_each_text(deductions_data)
                JOIN payslip_components epc ON epc.name = key AND epc.company_id = epddd.company_id
                JOIN account_period ap ON ap.id = {0}
                WHERE employee_id = epddd.employee_id
                group by key, employee_id, epc.sequence
                ORDER BY epc.sequence)ff
                GROUP BY employee_id) ) component_value
                    
                FROM employee_payslip_data epddd
                JOIN account_period app ON app.id = epddd.fiscalperiod_id
                WHERE epddd.fiscalperiod_id = {0} AND epddd.company_id = {2} 
                AND epddd.employee_id = ep.id
                    
                ) internal_final ) """.format(int(source_period_id), tuple(fiscal_period_ids), self.env.user.company_id.id)

        if compare_period_ids:
            for compare_period_id in compare_period_ids:
                compare_period = self.env['account.period'].browse(int(compare_period_id)).name
                header.append(compare_period)
                select_query += """, ( SELECT
                array[id, component_value::text,  rcs.symbol || to_char(component_value, 'FM9,99,99,990.00'), app_name] FROM (
                
                SELECT app.name as app_name, epddd.id::text , ( (SELECT SUM(component_value) FROM (
                select key as component, sum(value::float) as component_value, employee_id
                from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, epd.employee_id
                FROM employee_payslip_data epd
                WHERE epd.fiscalperiod_id = {0}
                AND epd.fiscalperiod_id in (SELECT id FROM account_period WHERE account_period.fiscal_year_id = epd.fiscalyear_id
                AND account_period.id = {0})
                ) final_subquery ) final_query
                cross join json_each_text(earnings_data)
                JOIN payslip_components epc ON epc.name = key AND epc.company_id = epddd.company_id
                JOIN account_period ap ON ap.id = {0}
                WHERE employee_id = epddd.employee_id
                group by key, employee_id, epc.sequence
                ORDER BY epc.sequence)ff
                GROUP BY employee_id ) - (SELECT SUM(component_value) FROM (
                select key as component, sum(value::float) as component_value, employee_id
                from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, epd.employee_id
                FROM employee_payslip_data epd
                WHERE epd.fiscalperiod_id = {0}
                AND epd.fiscalperiod_id in (SELECT id FROM account_period WHERE account_period.fiscal_year_id = epd.fiscalyear_id
                AND account_period.id = {0})
                ) final_subquery ) final_query
                cross join json_each_text(deductions_data)
                JOIN payslip_components epc ON epc.name = key AND epc.company_id = epddd.company_id
                JOIN account_period ap ON ap.id = {0}
                WHERE employee_id = epddd.employee_id
                group by key, employee_id, epc.sequence
                ORDER BY epc.sequence)ff
                GROUP BY employee_id) ) component_value
                    
                FROM employee_payslip_data epddd
                JOIN account_period app ON app.id = epddd.fiscalperiod_id
                WHERE epddd.fiscalperiod_id = {0} AND epddd.company_id = {2} 
                AND epddd.employee_id = ep.id
                    
                ) internal_final )  """.format(int(compare_period_id), tuple(fiscal_period_ids), self.env.user.company_id.id)
            report_query = select_query + """ FROM employee_payslip_data epdd
                LEFT JOIN employee_profile ep ON ep.id = epdd.employee_id
                JOIN res_company rc ON rc.id = epdd.company_id
                JOIN res_currency rcs ON rcs.id = rc.currency_id
                WHERE epdd.fiscalperiod_id in {0} AND epdd.company_id = {1}
                ORDER BY ep.employee_internal_id, ep.first_name;""".format(tuple(fiscal_period_ids), self.env.user.company_id.id)
            cr.execute(report_query)
            report_data = cr.fetchall()
            return {"data": report_data, "header": header}

    @api.model
    def get_payslips_components_comparison_data(self, data):
        cr = self._cr
        payslip_id = data['payslip_id']
        employee_id = data['employee_id']
        output_data = {'payslip_components': {}, 'payslip_data': {}}
        increementLetterObj = self.env['employee.increment.letter.data'].search_read([('employee_id', '=', int(employee_id)), ('company_id', '=', self.env.user.company_id.id), ('is_current_salary_structure', '=', True)], ['increment_component_data'])
        increment_component_data = json.loads(increementLetterObj[0]['increment_component_data'].replace("'", '"'))
        logging.info('increment_component_data')
        logging.info(increment_component_data)

        payslipObj = self.env['employee.payslip.data'].browse(int(payslip_id))
        payslip_working_days = payslipObj.no_of_days_present/payslipObj.no_of_working_days
        for increment_component in increment_component_data:
            print(increment_component['payslip_component'][1])
            increment_component['payslip_component'][1] = increment_component['payslip_component'][1].replace('Other Allowance', 'Other Allowances')
            if increment_component['type_of_salary_credited'] == 'Monthly':
                output_data['payslip_components'][increment_component['payslip_component'][1]] = [float(increment_component['amount']), round(float(increment_component['amount'])*payslip_working_days)]
            if increment_component['type_of_salary_credited'] == 'Quarterly':
                output_data['payslip_components'][increment_component['payslip_component'][1]] = [float(increment_component['amount']) / 4, round((float(increment_component['amount']) / 4)*payslip_working_days)]
            if increment_component['type_of_salary_credited'] == 'Yearly':
                output_data['payslip_components'][increment_component['payslip_component'][1]] = [float(increment_component['amount']) / 12, round((float(increment_component['amount']) / 12)*payslip_working_days)]
            if increment_component['type_of_salary_credited'] == 'Half Yearly':
                output_data['payslip_components'][increment_component['payslip_component'][1]] = [float(increment_component['amount']) / 6, round((float(increment_component['amount']) / 6)*payslip_working_days)]

        output_data['period_name'] = payslipObj.fiscalperiod_id.name

        query = """(select epc.name, COALESCE(value::float, 0.00) as component_value, final_query.name, working_days, 
                    ROUND(COALESCE(value::float, 0.00) * working_days) as component_value_working_days
                    from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, ap.name
                    , no_of_days_present/no_of_working_days as working_days
                    FROM employee_payslip_data epd
                    JOIN account_period ap ON ap.id = epd.fiscalperiod_id
                    WHERE epd.id = {0}
                    ) final_subquery ) final_query
                    cross join json_each_text(earnings_data) 
                    RIGHT JOIN payslip_components epc ON epc.name = key AND epc.company_id = {1}
                    WHERE epc.is_earnings = true AND epc.company_id = {1}
                    ORDER BY epc.sequence)

                    UNION ALL

                    (select epc.name, COALESCE(value::float, 0.00) as component_value, final_query.name, working_days,
                    ROUND(COALESCE(value::float, 0.00) * working_days) as component_value_working_days
                    from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, ap.name
                    , no_of_days_present/no_of_working_days as working_days
                    FROM employee_payslip_data epd
                    JOIN account_period ap ON ap.id = epd.fiscalperiod_id
                    WHERE epd.id = {0}
                    ) final_subquery ) final_query
                    cross join json_each_text(deductions_data) 
                    RIGHT JOIN payslip_components epc ON epc.name = key AND epc.company_id = {1}
                    WHERE epc.is_deduction = true AND epc.company_id = {1}
                    ORDER BY epc.sequence);
                """
        source_query = query.format(int(payslip_id), self.env.user.company_id.id)
        cr.execute(source_query)
        output_data['payslip_data'] = cr.fetchall()
        return output_data

    @api.model
    def get_payslips_comparison_data(self, data):
        cr = self._cr
        target_payslip_id = data['target_payslip_id'] if 'target_payslip_id' in data else None
        source_payslip_id = data['source_payslip_id']
        output_data = {}
        query = """(select epc.name, COALESCE(value::float, 0.00) as component_value, final_query.name
            from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, ap.name
            FROM employee_payslip_data epd
            JOIN account_period ap ON ap.id = epd.fiscalperiod_id
            WHERE epd.id = {0}
            ) final_subquery ) final_query
            cross join json_each_text(earnings_data) 
            RIGHT JOIN payslip_components epc ON epc.name = key AND epc.company_id = {1}
            WHERE epc.is_earnings = true AND epc.company_id = {1}
            ORDER BY epc.sequence)
            
            UNION ALL
                
            (select epc.name, COALESCE(value::float, 0.00) as component_value, final_query.name
            from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json, ap.name
            FROM employee_payslip_data epd
            JOIN account_period ap ON ap.id = epd.fiscalperiod_id
            WHERE epd.id = {0}
            ) final_subquery ) final_query
            cross join json_each_text(deductions_data) 
            RIGHT JOIN payslip_components epc ON epc.name = key AND epc.company_id = {1}
            WHERE epc.is_deduction = true AND epc.company_id = {1}
            ORDER BY epc.sequence);
        """
        source_query = query.format(int(source_payslip_id), self.env.user.company_id.id)
        cr.execute(source_query)
        output_data['source_data'] = cr.fetchall()
        if target_payslip_id:
            target_query = query.format(int(target_payslip_id), self.env.user.company_id.id)
            cr.execute(target_query)
            output_data['target_data'] = cr.fetchall()
        else:
            output_data['target_data'] = []
        return output_data

    
class payslip_template_data(models.TransientModel):
    _name = "payslip.template.data"
    _description ="Payslip Template Data"
    
    fiscalyear_id = fields.Many2one("account.fiscalyear")
    fiscalperiod_id = fields.Many2one("account.period")
    data = fields.Binary(string = 'File',readonly = True)
    filename = fields.Char(string ='Filename',readonly = True)
    import_data = fields.Binary(string = 'Import Data File')
    import_filename = fields.Binary(string = 'Import Filename')
    no_of_working_days = fields.Integer("No. Of Working Days")
    calendar_days = fields.Integer("Calendar Days")
    
    def export_payslip_data_template(self):
        cr = self._cr
        if not self.fiscalyear_id or not self.fiscalperiod_id:
            raise ValidationError(_('Fiscal Year and Period is required.'))
        if not self.no_of_working_days or not self.calendar_days:
            raise ValidationError(_('Calendar Days and Working Days is required.'))
        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data)
        sheet1 = wbk.add_worksheet("Payslip Data")
        
        sheet1.show_grid = False
        cr.execute(""" SELECT name FROM payslip_components
                WHERE company_id = {0}
                ORDER BY CASE WHEN is_earnings = true THEN 1
                  WHEN is_deduction = true THEN 2
                END, sequence;""".format(self.env.user.company_id.id))
        payslip_components = cr.fetchall()
        
        cr.execute(""" SELECT DISTINCT ep.employee_internal_id, CONCAT_WS(' ', ep.first_name, ep.middle_name, ep.last_name), 
            (SELECT CONCAT(to_char(ap.date_start, 'Mon'), '/' , to_char(ap.date_start, 'YYYY'))
            FROM account_period ap 
            WHERE ap.id = {3}
            LIMIT 1), ep.designation, ep.work_location,  {4}, {5}, 
            ep.bank_name, ep.ifsc_code, ep.bank_account_number
            FROM employee_profile ep
            WHERE  ep.company_id = {6} AND (ep.is_active = true
            OR (
                ep.is_active = false AND (ep.relieving_date <= '{1}' AND ep.relieving_date >= '{0}')
            ))
            ORDER BY ep.employee_internal_id ASC;""".format(self.fiscalperiod_id.date_start, self.fiscalperiod_id.date_stop, self.fiscalyear_id.id, self.fiscalperiod_id.id, self.no_of_working_days, self.calendar_days, self.env.user.company_id.id))
        existing_employee_data = cr.fetchall()
        # payslip_components = payslip_components[0] if payslip_components else []
        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True,
                                     'text_wrap': True, 'valign': 'vcenter', 'align': 'center',
                                     'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_no_border_dict = {'border': 0,'text_wrap': True,'valign': 'vleft'}
        
        header_format = wbk.add_format(headers_style_dict_center)
        normal_style = wbk.add_format(normal_no_border_dict)
        
        sheet1.set_column(0, 0, 14)
        sheet1.set_column(1, 1, 20)
        sheet1.set_column(2, 2, 20)
        sheet1.set_column(3, 3, 25)
        sheet1.set_column(4, 4, 20)
        sheet1.set_column(5, 6, 20)
        sheet1.set_column(7, 9+len(payslip_components), 25)
        s3 = 0 
        
        sheet1.write(s3, 0, "Employee ID", header_format)
        sheet1.write(s3, 1, "Employee Name", header_format)
        sheet1.write(s3, 2, "Month/Year", header_format)
        sheet1.write(s3, 3, "Designation", header_format)
        sheet1.write(s3, 4, "Location", header_format)
        sheet1.write(s3, 5, "No of working days", header_format)
        sheet1.write(s3, 6, "No of Days Present", header_format)
        sheet1.write(s3, 7, "Bank Name", header_format)
        sheet1.write(s3, 8, "IFSC Code", header_format)
        sheet1.write(s3, 9, "Account Number", header_format)
        
        col_num = 10
        val_num = 10
        for component in payslip_components:
            sheet1.write(s3, col_num, component[0], header_format)
            col_num += 1
            
        s3 = 1   
        for empData in existing_employee_data:
            for index, cellvalue in enumerate(empData):
                cellvalue = cellvalue if cellvalue else ''
                # if index < val_num:
                sheet1.write(s3, index, cellvalue, normal_style)
                # else:
                #     logging.info(index)
                #     logging.info(cellvalue)
                #     logging.info('data - {0}'.format(payslip_components[index-10][0]))
            s3 = s3+1
        
        wbk.close()
        out = base64.encodestring(file_data.getvalue())
        self.write({'data': out, 'filename': 'Payslip Import Template.xlsx'})
        return { 'type': 'ir.actions.act_url',
                 'url': '/hrms_paylsip_template_download?id=' + str(self.id) + '&db=' + str(cr.dbname) + '&uid=' + str(self.env.uid), 
                 'nodestroy': True, 'target': 'new'}    
    
    def import_payslip_data_template(self):
        if not self.import_data:
            raise ValidationError(_('Import File is not available.'))
        excel_file = base64.decodebytes(self.import_data)
        wbk = xlrd.open_workbook(file_contents=excel_file)
        sheet = wbk.sheet_by_index(0)
        row_length=sheet.nrows
        col_length=sheet.ncols
        finalDictlist = []
        defaultTaxExemptDict = {}
        defaultTaxDeductDict = {}
        headings = [str(cell.value) for cell in sheet.row(0)]
        employeeTaxConfigObj = self.env['employee.tax.declarations.components'].search([('active', '=', True), ('show_in_payslip','=',True)], order='sequence asc')
        for employeeTaxConfigData in employeeTaxConfigObj:
            if employeeTaxConfigData.is_exemption:
                defaultTaxExemptDict.update({employeeTaxConfigData.name:0})
            if employeeTaxConfigData.is_deduction:
                defaultTaxDeductDict.update({employeeTaxConfigData.name:0})
        if row_length == 1:
            raise ValidationError(_('No Data Found.'))
        for row in range(1,row_length):
            row_data = []
            for col in range (0,col_length):
                row_data.append(sheet.cell_value(row,col))
            finalDictlist.append({headings[i]: row_data[i] for i in range(len(headings))})
        # coll = 10
        for finalDict in finalDictlist:
            dataDict = {}
            earningsDict = {}
            deductionsDict = {}
            taxExemptDict = {}
            taxDeductDict = {}
            for index, (key, value) in enumerate(finalDict.items()):
                if key == 'Employee ID' and value:
                    empObj = self.env['employee.profile'].search([('employee_internal_id', '=', value.strip())])
                    if empObj:
                        dataDict['employee_id'] = empObj.id
                        if empObj.middle_name and empObj.last_name:
                            employee_full_name = empObj.first_name + ' ' + empObj.middle_name + ' ' + empObj.last_name
                        elif empObj.last_name:
                            employee_full_name = empObj.first_name + ' ' + empObj.last_name
                        else:
                            employee_full_name = empObj.first_name
                        dataDict['employee_name'] = employee_full_name
                    else:
                        raise ValidationError(_("Employee - {0} doesn't exist.".format(value)))
                elif key == 'Month/Year' and value:
                    pay_date = str(value).split('/')
                    month = pay_date[0] 
                    year = pay_date[1]
                    periodObj = self.env['account.period'].search([('company_id', '=', self.env.user.company_id.id), ('code', '=', str("{:02d}".format(abbr_to_month[month]))+'/'+str(year))])
                    if periodObj:
                        dataDict['fiscalperiod_id'] = periodObj.id
                        dataDict['fiscalyear_id'] = periodObj.fiscal_year_id.id
                        employeeTaxObj = self.env['employee.tax.declarations.data'].search_read([('fiscalyear_id', '=', periodObj.fiscal_year_id.id),('employee_id','=',empObj.id), ('is_active','=',True)])
                        if employeeTaxObj:
                            employeeTaxObj = employeeTaxObj[0]
                            dataDict['scheme_opted'] = employeeTaxObj['scheme_opted']
                            taxExemptDict = employeeTaxObj['exemptions_data']
                            taxDeductDict = employeeTaxObj['deductions_data']
                        else:
                            taxExemptDict = json.dumps(defaultTaxExemptDict)
                            taxDeductDict = json.dumps(defaultTaxDeductDict)
                    else:
                        raise ValidationError(_('Account Period {0} not found.'.format(str("{:02d}".format(abbr_to_month[month]))+'/'+str(year))))
                elif key == 'Designation':
                    if value:
                        dataDict['employee_designation'] = value
                    else:
                        dataDict['employee_designation'] = empObj.designation
                elif key == 'Location':
                    if value:
                        dataDict['employee_location'] = value
                    else:
                        dataDict['employee_location'] = empObj.work_location
                elif key == 'No of working days' and value:
                    dataDict['no_of_working_days'] = float(value)
                elif key == 'No of Days Present' and value:
                    dataDict['no_of_days_present'] = float(value)
                elif key == 'Bank Name':
                    if value:
                        dataDict['employee_bank_name'] = value
                    else:
                        dataDict['employee_bank_name'] = empObj.bank_name
                elif key == 'IFSC Code':
                    if value:
                        dataDict['employee_bank_ifsc_code'] = value
                    else:
                        dataDict['employee_bank_ifsc_code'] = empObj.ifsc_code
                elif key == 'Account Number':
                    value = (str(value).split('.')[0])
                    # value = value.zfill(12)
                    if value:
                        dataDict['employee_bank_acc_number'] = value
                    else:
                        dataDict['employee_bank_acc_number'] = empObj.bank_account_number
                else:
                    compObj = self.env['payslip.components'].search([('name', '=', key)])
                    if compObj and compObj.is_earnings == True:
                        if value == 0 or value == '0' or value != '' or value == 0.0:
                            earningsDict.update({key: value})
                    elif compObj and compObj.is_deduction == True:
                        if value == 0 or value == '0' or value != '' or value == 0.0:
                            deductionsDict.update({key: value})
            dataDict['earnings_data'] = json.dumps(earningsDict)
            dataDict['deductions_data'] = json.dumps(deductionsDict)
            dataDict['tax_exemptions_data'] = taxExemptDict
            dataDict['tax_deductions_data'] = taxDeductDict
            dataDict['pf_account_number'] = empObj.pf_account_number
            dataDict['universal_account_number'] = empObj.universal_account_number
            if empObj.employee_type_id.name == 'External Consultant':
                dataDict['template_id'] = self.env['email.template'].search([('name', '=', 'External Consultant Payslip Format'), ('active', '=', True)]).id
            else:
                dataDict['template_id'] = self.env['email.template'].search([('name', '=', 'Payslip Format'), ('active', '=', True)]).id
            existingPayslipObj = self.env['employee.payslip.data'].search([('fiscalperiod_id', '=', dataDict['fiscalperiod_id']), ('fiscalyear_id', '=', dataDict['fiscalyear_id']), ('employee_id', '=', dataDict['employee_id'])])
            if existingPayslipObj:
                existingPayslipObj.unlink()
            self.env['employee.payslip.data'].create(dataDict)
        action_obj = self.env['ir.actions.client'].sudo().search([('tag', '=', 'hrms.employees.payslip.tree.view'), ('context', '=', '{}')])
        return {
            'type': 'ir.actions.act_url',
            'url': '/web#action=%s' %(action_obj.id),
            'target': 'self',
        }


class employee_tax_declarations_components(models.Model):
    _name = 'employee.tax.declarations.components'
    _description = "Employee Tax Declarations Components"
    
    name = fields.Char("Name", required = True)
    is_deduction = fields.Boolean("Is Deduction")
    is_exemption = fields.Boolean("Is Exception")
    active = fields.Boolean("Active", default = True)
    sequence = fields.Integer("Sequence", default=0, required = True)
    show_in_payslip = fields.Boolean("Show in Payslip", default=True)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    is_template = fields.Boolean("Use it as template", default=False)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(employee_tax_declarations_components, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result 


class employee_tax_declarations_data(models.Model):
    _name = 'employee.tax.declarations.data'
    _description = "Employee Tax Declarations Data"
    
    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    fiscalyear_id = fields.Many2one("account.fiscalyear", required=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    deductions_data = fields.Text("Deductions Data")
    exemptions_data = fields.Text("Exemptions Data")
    scheme_opted = fields.Selection([('New', 'New'), ('Old', 'Old')], "Scheme Opted")
    is_active = fields.Boolean("Is Active", default=True)


class employee_tax_declarations_template(models.TransientModel):
    _name = "employee.tax.declarations.template"
    _description = "Employee Tax Declarations Template"
    
    fiscalyear_id = fields.Many2one("account.fiscalyear", readonly=True)
    data = fields.Binary(string='File', readonly=True)
    fiscalyear_id = fields.Many2one("account.fiscalyear", 'Fiscal Year')
    filename = fields.Char(string='Filename',readonly=True)
    import_data = fields.Binary(string='Import Data File')
    import_filename = fields.Binary(string='Import Filename')

    def import_tax_declarations_template(self):
        if not self.import_data:
            raise ValidationError(_('Import File is not available.'))
        excel_file=base64.decodebytes(self.import_data)
        wbk = xlrd.open_workbook(file_contents=excel_file)
        sheet = wbk.sheet_by_index(0)
        row_length = sheet.nrows
        col_length = sheet.ncols
        finalDictlist = []
        headings = [str(cell.value) for cell in sheet.row(0)]
        if row_length == 1:
            raise ValidationError(_('No Data Found.'))
        for row in range(1, row_length):
            row_data = []
            for col in range (0,col_length):
                row_data.append(sheet.cell_value(row,col))
            finalDictlist.append({headings[i]: row_data[i] for i in range(len(headings))})
        for finalDict in finalDictlist:
            dataDict = {}
            exemptionDict = {}
            deductionsDict = {}
            for index, (key, value) in enumerate(finalDict.items()):
                if key == 'Employee ID' and value:
                    empObj = self.env['employee.profile'].search([('employee_internal_id','=',value.strip())])
                    if empObj:
                        dataDict['employee_id'] = empObj.id
                    else:
                        raise ValidationError(_("Employee - {0} doesn't exist.".format(value)))
                if key == 'Year Code' and value:
                    fiscalyearObj = self.env['account.fiscalyear'].search([('code', '=', value)])
                    if fiscalyearObj:
                        dataDict['fiscalyear_id'] = fiscalyearObj.id
                    else:
                        raise ValidationError(_("Fiscal Year - {0} doesn't exist.".format(value)))
                elif key == 'Scheme' and value:
                    dataDict['scheme_opted'] = value
                else:
                    compObj = self.env['employee.tax.declarations.components'].search([('name','=',key)])
                    if compObj.show_in_payslip == False:
                        key = key+':display_none'
                    if compObj and compObj.is_exemption == True:
                        if value:
                            exemptionDict.update({key: value})
                        else:
                            exemptionDict.update({key: 0})
                    elif compObj and compObj.is_deduction == True:
                        if value:
                            deductionsDict.update({key: value})
                        else:
                            deductionsDict.update({key: 0})
            dataDict['exemptions_data'] = json.dumps(exemptionDict)
            dataDict['deductions_data'] = json.dumps(deductionsDict)
            existingPayslipObj = self.env['employee.tax.declarations.data'].search([('fiscalyear_id','=',dataDict['fiscalyear_id']), ('employee_id','=',dataDict['employee_id'])])
            if existingPayslipObj:
                existingPayslipObj.write({'is_active':False})
            self.env['employee.tax.declarations.data'].create(dataDict)
        return True
    
    def export_tax_declarations_template(self):
        cr = self._cr
        if not self.fiscalyear_id:
            raise ValidationError(_('Fiscal Year is required.'))
        year_code = self.fiscalyear_id.code
        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data)
        sheet1 = wbk.add_worksheet("Tax Declaration Data")
        
        sheet1.show_grid = False
        cr.execute(""" SELECT name FROM employee_tax_declarations_components
            WHERE company_id = {0}
            ORDER BY CASE WHEN is_exemption = true THEN 1
            WHEN is_deduction = true THEN 2
            END, sequence;""".format(self.env.user.company_id.id))
        tax_declarations_components = cr.fetchall()
        
        cr.execute(""" SELECT DISTINCT ep.employee_internal_id, CONCAT_WS(' ', ep.first_name, ep.middle_name, ep.last_name), COALESCE(etdd.scheme_opted, '')
            FROM employee_tax_declarations_data etdd
            RIGHT JOIN employee_profile ep ON ep.id = etdd.employee_id AND etdd.is_active = true
            WHERE ep.is_active = true AND ep.company_id = {0}
            ORDER BY ep.employee_internal_id ASC;""".format(self.env.user.company_id.id))
        existing_tax_declarations_data = cr.fetchall()
        
        #tax_declarations_components = tax_declarations_components[0] if tax_declarations_components else []
        headers_style_dict_center = {
            'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align':'center',
            'indent': 0, 'font_size': 10, 'font_color': '#ffffff','font_name': 'Arial'}
        normal_no_border_dict = {'border': 0, 'text_wrap': True, 'valign': 'vleft'}
        
        header_format = wbk.add_format(headers_style_dict_center)
        normal_style= wbk.add_format(normal_no_border_dict)
        
        sheet1.set_column(0, 0, 14)
        sheet1.set_column(1, 1, 20)
        sheet1.set_column(2, 2, 20)
        sheet1.set_column(3, 3, 25)
        sheet1.set_column(4, 4, 20)
        sheet1.set_column(5, 6, 20)
        sheet1.set_column(7, 9+len(tax_declarations_components), 25)
        s3 = 0 
        
        sheet1.write(s3, 0, "Employee ID", header_format)
        sheet1.write(s3, 1, "Employee Name", header_format)
        sheet1.write(s3, 2, "Year Code", header_format)
        sheet1.write(s3, 3, "Scheme", header_format)
        
        col_num = 4
        for component in tax_declarations_components:
            sheet1.write(s3, col_num, component[0], header_format)
            col_num += 1
        s3 = 1   
        for existing_tax_declaration_data in existing_tax_declarations_data:
            sheet1.write(s3, 0, existing_tax_declaration_data[0], normal_style)
            sheet1.write(s3, 1, existing_tax_declaration_data[1], normal_style)
            sheet1.write(s3, 2, year_code, normal_style)
            sheet1.write(s3, 3, existing_tax_declaration_data[2], normal_style)
            s3 = s3+1
        
        wbk.close()
        out = base64.encodestring(file_data.getvalue())
        self.write({'data':out, 'filename':'Tax Declaration Import Template.xlsx'})
        return {'type': 'ir.actions.act_url',
                'url': '/hrms_tax_declaration_template_download?id=' + str(self.id) + '&db=' + str(cr.dbname) + '&uid=' + str(self.env.uid),
                'nodestroy': True, 'target': 'new'}
        
    def export_tax_declarations_data(self):
        cr = self._cr
        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data)
        sheet1 = wbk.add_worksheet("Tax Declaration Data")
        deductions_data = []
        exemptions_data = []
        sheet1.show_grid = False
        cr.execute(""" SELECT etdd.deductions_data::json, etdd.exemptions_data::json, 
            ep.employee_internal_id, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) as employee_name, afy.code
            FROM employee_tax_declarations_data etdd
            JOIN employee_profile ep ON ep.id = etdd.employee_id 
            JOIN account_fiscalyear afy ON afy.id = etdd.fiscalyear_id
            WHERE etdd.is_active = true AND ep.company_id = {0};""".format(self.env.user.company_id.id))
        tax_declarations_data = cr.fetchall()
        tax_declarations_data = [list(j) for j in tax_declarations_data]
        for declarations_data in tax_declarations_data:
            exemptions_data.append(declarations_data[1])
            deductions_data.append(declarations_data[0])
        # tax_declarations_data = tax_declarations_data[0] if tax_declarations_data else []
        headers_style_dict_center = { 'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_dict = {'border': 1,'text_wrap': True,'valign': 'vleft'}
        
        header_format = wbk.add_format(headers_style_dict_center)
        normal_style= wbk.add_format(normal_dict)
        
        sheet1.set_column(0, 0, 14)
        sheet1.set_column(1, 1, 20)
        sheet1.set_column(2, 2, 20)
        sheet1.set_column(3, 3, 25)
        sheet1.set_column(4, 4, 20)
        sheet1.set_column(5, 6, 20)
        s3 = 0 
        col = 3
        sheet1.write(s3, 0, "Employee ID", header_format)
        sheet1.write(s3, 1, "Employee Name", header_format)
        sheet1.write(s3, 2, "Year Code", header_format)
        deductionsKeys = list(frozenset().union(*deductions_data))
        for i in deductions_data:
            for j in deductionsKeys:
                if j not in i:
                    i[j] = 0
        exemptionsKeys = list(frozenset().union(*exemptions_data))
        for i in exemptions_data:
            for j in exemptionsKeys:
                if j not in i:
                    i[j] = 0
        sheet1.set_column(7, 9+len(exemptionsKeys)+len(deductionsKeys), 25)
        for exemptionsKey in exemptionsKeys:
            sheet1.write(s3, col, exemptionsKey, header_format)
            col = col+1
        for deductionsKey in deductionsKeys:
            sheet1.write(s3, col, deductionsKey, header_format)
            col = col+1
        s3 = s3+1   
        for index, cellvalue in enumerate(tax_declarations_data):
            sheet1.write(s3, 0, cellvalue[2], normal_style)
            sheet1.write(s3, 1, cellvalue[3], normal_style)
            sheet1.write(s3, 2, cellvalue[4], normal_style)
            coldy = 3
            for exemptionsKey in exemptionsKeys:
                sheet1.write(s3, coldy,exemptions_data[index][exemptionsKey], normal_style)
                coldy = coldy+1
            for deductionsKey in deductionsKeys:
                sheet1.write(s3, coldy,deductions_data[index][deductionsKey], normal_style)
                coldy = coldy+1
            s3 = s3+1
        wbk.close()
        out = base64.encodebytes(file_data.getvalue())
        self.write({'data': out, 'filename': 'Tax Declaration Active Data.xlsx'})
        return {'type': 'ir.actions.act_url',
                'url': '/hrms_tax_declaration_template_download?id=' + str(self.id) + '&db=' + str(cr.dbname) + '&uid=' + str(self.env.uid),
                'nodestroy': True, 'target': 'new'}
