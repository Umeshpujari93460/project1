# -*- coding: utf-8 -*-
from odoo import api, fields, models, _
import logging
import urllib.parse
import base64
import io
from odoo.tools.pdf import merge_pdf
from ast import literal_eval
import re
from zipfile import ZipFile


class employee_form16_details(models.Model):
    _name = 'employee.form16.details'
    _description = "Employee Form 16 Details"  
    
    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    file_data = fields.Binary("Form 16 File")
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    filename = fields.Char("Form 16 Filename")
    fiscalyear_id = fields.Many2one("account.fiscalyear", required=True)
    status = fields.Selection([('Initiated', 'Initiated'), ('Approved', 'Approved'), ('Rejected', 'Rejected')], default='Initiated')

    # @api.model
    # def get_employee_form16_data(self, data):
    #     if 'is_authentication_required' in data and data['is_authentication_required']:
    #         self.env['res.users']._check_credentials(data['password'], {'interactive': False})
    #     form16_data = self.env['employee.form16.details'].search_read([('employee_id','=',data['employee_id']),('status','=','Approved')], fields=['fiscalperiod_id','id'])
    #     return form16_data
    
    @api.model
    def get_employees_form16_data(self, data):
        queryCondition = ''
        if not data:
            data = dict()
        fiscalYearObj = self.env['account.fiscalyear'].get_current_fiscalyear(exception=False)
        # fiscalYearObj = self.env['account.fiscalyear'].search([('code','=',str(date.today().year)[-2:]+'-'+str(date.today().year+1)[-2:])])
        query = """
            SELECT efd.id, ep.employee_internal_id ,CONCAT_WS(' ',first_name, middle_name, last_name) as employee_name, af.code month_year,''
            FROM employee_form16_details efd
            JOIN employee_profile ep ON ep.id = efd.employee_id
            JOIN account_fiscalyear af ON af.id = efd.fiscalyear_id
            WHERE 1 = 1
        """
        query = query + ' %(where)s'
        search_data = self.env['employee.form16.details']._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(search_data, int) and not isinstance(search_data, list):
            from_clause, where_clause, where_clause_params = search_data.get_sql()
            # where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause, 'efd')
            where_clause = "and "+where_clause if where_clause else where_clause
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
                    ''' % ('%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%')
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
        cr = self.env.cr
        cr.execute('''select count(*) from ('''+query + queryCondition + ''')main''')
        count = cr.fetchone()
        cr.execute(query+queryCondition+queryOrder) 
        data = cr.fetchall()
        result = {'count': count and count[0], 'data': data}
        return result
    
    @api.model
    def import_form16_files(self, data):
        cr = self._cr
        form16Obj = {}
        fiscalyear_id = int(data['fiscayear_id'])
        file_like_object = io.BytesIO(base64.b64decode(data['zipObj']))
        zipfile_ob = ZipFile(file_like_object)
        for file_name in zipfile_ob.namelist():
            pan_number = file_name.split('_')[0]
            if pan_number and re.search(re.compile("[A-Z]{5}[0-9]{4}[A-Z]{1}"), pan_number):
                empObj = self.env['employee.profile'].search([('permanent_account_number', '=', pan_number)])
                if empObj:
                    form16Obj['employee_id'] = empObj.id
                    form16Obj['fiscalyear_id'] = fiscalyear_id
                    form16Obj['filename'] = file_name
                    form16Obj['status'] = 'Initiated'
                    form16Obj['file_data'] = base64.b64encode(zipfile_ob.read(file_name))
                    existingObj = self.env['employee.form16.details'].search([('employee_id', '=', empObj.id), ('fiscalyear_id', '=', fiscalyear_id)])
                    if not existingObj:
                        self.env['employee.form16.details'].create(form16Obj)
                    else:
                        existingObj.write(form16Obj)
                else:
                    empIdentityObj = self.env['employee.identity.information'].search([('document_type', '=', 'PAN'), ('document_number', '=', pan_number)])
                    if empIdentityObj:
                        form16Obj['employee_id'] = empIdentityObj.employee_id.id
                        form16Obj['fiscalyear_id'] = fiscalyear_id
                        form16Obj['filename'] = file_name
                        form16Obj['status'] = 'Initiated'
                        form16Obj['file_data'] = base64.b64encode(zipfile_ob.read(file_name))
                        existingObj = self.env['employee.form16.details'].search([('employee_id', '=', empIdentityObj.employee_id.id), ('fiscalyear_id', '=', fiscalyear_id)])
                        if not existingObj:
                            self.env['employee.form16.details'].create(form16Obj)
                        else:
                            existingObj.write(form16Obj)
            else:
                new_file_name = file_name
                new_file_name = new_file_name.replace('.pdf', '')
                new_file_name = new_file_name.split('/')[-1]
                cr.execute("""SELECT id FROM employee_profile
                    WHERE company_id = {1} AND to_tsvector('simple', concat_ws(' ', first_name, middle_name, last_name))
                    @@ plainto_tsquery('simple', '{0}');""".format(new_file_name, self.env.user.company_id.id))
                emp_id = cr.fetchone()
                if emp_id and emp_id[0]:
                    empObj = self.env['employee.profile'].search([('id', '=', emp_id[0])])
                    if empObj:
                        form16Obj['employee_id'] = empObj.id
                        form16Obj['fiscalyear_id'] = fiscalyear_id
                        form16Obj['filename'] = file_name
                        form16Obj['status'] = 'Initiated'
                        form16Obj['file_data'] = base64.b64encode(zipfile_ob.read(file_name))
                        existingObj = self.env['employee.form16.details'].search(
                            [('employee_id', '=', empObj.id), ('fiscalyear_id', '=', fiscalyear_id)])
                        if not existingObj:
                            self.env['employee.form16.details'].create(form16Obj)
                        else:
                            existingObj.write(form16Obj)
        return True
    
    @api.model
    def approve_form16_data(self, data):
        for id in data:
            form16_obj = self.env['employee.form16.details'].browse(id)
            form16_obj.write({'status': 'Approved'})
        self.send_form16_email(data)
        return True
    
    @api.model
    def send_form16_email(self, form16ids):
        dataObj = {}
        mail_corres_obj = self.env['employee.mail.correspondence']
        for form16id in form16ids:
            form16_obj = self.env['employee.form16.details'].browse(form16id)
            dataObj.update({'empObj': form16_obj.employee_id, 'form16_obj': form16_obj})
            if form16_obj.employee_id.is_active == True:
                # if form16_obj.employee_id.status == 'Approved':
                employee_form16_approval_template = self.env['email.template'].search_read([('name', '=', 'Employee Form16 Approved')], ['email_subject', 'email_body'])
                if employee_form16_approval_template and employee_form16_approval_template[0]:
                    email_body = employee_form16_approval_template[0]['email_body']
                    email_subject = employee_form16_approval_template[0]['email_subject']
                    email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Employee Form16 Approved')
                    email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Employee Form16 Approved')
                    employeeEmailObj = mail_corres_obj.send_automated_email(email_subject, email_body, form16_obj.employee_id.email, '', form16_obj.employee_id, trackAudit=False)
                else:
                    logging.error('Configure Email Template name as - "Employee Form16 Approved"')
            else:
                if form16_obj.employee_id.personal_email:
                    employee_form16_approval_template = self.env['email.template'].search_read([('name', '=', 'Employee Form16 Approved - Inactive Employees')],['email_subject','email_body'])
                    if employee_form16_approval_template and employee_form16_approval_template[0]:
                        email_body = employee_form16_approval_template[0]['email_body']
                        email_subject = employee_form16_approval_template[0]['email_subject']
                        email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Employee Form16 Approved - Inactive Employees')
                        email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Employee Form16 Approved - Inactive Employees')
                        form16Content = self.download_form16_file([form16id])
                        attachmentList = [{'file_name': form16Content['filename'], 'data': form16Content['filecontent']}]
                        employeeEmailObj = mail_corres_obj.send_automated_email(email_subject, email_body, form16_obj.employee_id.personal_email, '', form16_obj.employee_id, trackAudit=False, attachmentList=attachmentList)
                    else:
                        logging.error('Configure Email Template name as - "Employee Form16 Approved - Inactive Employees"')
        return True
    
    @api.model
    def get_employee_form16_data(self, data):
        if 'is_authentication_required' in data and data['is_authentication_required']:
            base64_password = data['password']
            base64_bytes = base64_password.encode()
            password_bytes = base64.b64decode(base64_bytes)
            password = password_bytes.decode()
            password = urllib.parse.unquote(password)
            self.env['res.users']._check_credentials(password, {'interactive': False})
        form16_data = self.env['employee.form16.details'].search_read([('employee_id', '=', data['employee_id']), ('status', '=', 'Approved')], fields=['fiscalyear_id', 'id'])
        return form16_data
    
    @api.model
    def download_form16_file(self, ids):
        cr = self._cr
        data = []
        filename = 'employee_form16s.pdf'
        if len(ids) == 1:
            form16Obj = self.env['employee.form16.details'].search([('id', '=', ids[0])])
            empObj = form16Obj.employee_id
            cr.execute("""SELECT COALESCE(NULLIF(ep.permanent_account_number, ''),
                COALESCE((SELECT COALESCE(document_number, '') FROM employee_identity_information 
                WHERE document_type = 'PAN' 
                AND employee_id = ep.id), ''))
                FROM employee_profile ep
                WHERE ep.id = {0}""".format(empObj.id))
            pan_no = cr.fetchone()
            pan_no = pan_no[0]
            if empObj.middle_name and empObj.last_name:
                employee_full_name = empObj.first_name + '_' + empObj.middle_name + '_' + empObj.last_name
            elif empObj.last_name:
                employee_full_name = empObj.first_name + '_' + empObj.last_name
            else:
                employee_full_name = empObj.first_name
            filename = pan_no + '_' + employee_full_name + '_FY' + str(form16Obj.fiscalyear_id.code) + '.pdf'
        attachments_data = self.env['ir.attachment'].search_read([('res_model','=','employee.form16.details'),('res_id','in',ids),('res_field','=','file_data')],['raw'])
        for attach_data in attachments_data:
            data.append(attach_data['raw'])
        merged_pdfs = merge_pdf(data)
        return {'filecontent': base64.b64encode(merged_pdfs), 'filename': filename}
