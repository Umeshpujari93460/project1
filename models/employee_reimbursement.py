# -*- coding: utf-8 -*-
from odoo import api, fields, models, _, tools
import datetime
import base64
import logging
from ast import literal_eval
import re
import xlsxwriter
from io import BytesIO
import requests
from .config import EmailConfig

REIMBURSE_STATUS = [('Initiated', 'Initiated'), ('Submitted', 'Submitted'), ('Approved', 'Approved'), ('Rejected', 'Rejected'), ("Terminated", "Terminated")]
REIMBURSE_PAYMENT_STATUS = [('Initiated', 'Initiated'), ('Reimbursed', 'Reimbursed'), ('Not Applicable', 'Not Applicable')]
REIMBURSE_TAX_STATUS = [('Not Filed', 'Not Filed'), ('Filed', 'Filed'), ('Not Applicable', 'Not Applicable'), ('Input Credit Not Applicable', 'Input Credit Not Applicable')]


class employee_reimbursement_details(models.Model):
    _name = 'employee.reimbursement.details'
    _description = 'Employee Reimbursement Details'

    employee_id = fields.Many2one("employee.profile", "Employee ID", ondelete='restrict', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    bill_number = fields.Char("Bill Number")
    reimbursement_id = fields.Char("Reimbursement ID")
    invoice_date = fields.Datetime("Invoice Date", default=fields.Date.context_today)
    cgst_amount = fields.Float('CGST Amount', digits=(16, 4), default=0.0)
    sgst_amount = fields.Float('SGST Amount', digits=(16, 4), default=0.0)
    igst_amount = fields.Float('IGST Amount', digits=(16, 4), default=0.0)
    total_amount = fields.Float('Total Amount', digits=(16, 4), default=0.0)
    tds_amount = fields.Float('TDS Amount', digits=(16, 4), default=0.0)
    total_tax_amount = fields.Float('Total Tax Amount', compute='_compute_total_tax_amount', digits=(16, 4), default=0.0, store=True)
    submitted_datetime = fields.Datetime('Submitted Datetime')
    approved_datetime = fields.Datetime('Approved Datetime')
    rejected_datetime = fields.Datetime('Rejected Datetime')
    bill_attachment_file = fields.Binary("Bill Attachment")
    bill_attachment_file_name = fields.Char("Bill Attachment Name")

    is_gst_applicable = fields.Boolean('Is GST Applicable', default=True)
    is_rent = fields.Boolean('Is Rent', default=False)

    status = fields.Selection(REIMBURSE_STATUS, "Status", default="Initiated")
    payment_status = fields.Selection(REIMBURSE_PAYMENT_STATUS, "Payment Status", default="Initiated")
    payment_processed_datetime = fields.Datetime('Payment Processed Datetime')
    payment_date = fields.Date('Payment Date')
    payment_comments = fields.Text('Payment Comments')

    tax_status = fields.Selection(REIMBURSE_TAX_STATUS, "Tax Status", default="Not Filed")
    tax_processed_datetime = fields.Datetime('Tax Processed Datetime')
    tax_filed_date = fields.Date('Tax Filed Date')
    tax_submitted_period = fields.Many2one("account.period", "Tax Filed Period")
    tax_comments = fields.Text('Tax Comments')

    customer_name = fields.Char("Customer Name")
    customer_gst_number = fields.Char("Customer GST Number")
    customer_address = fields.Char("Customer Address")

    fiscalyear_id = fields.Many2one("account.fiscalyear", 'Fiscal Year')
    fiscalperiod_id = fields.Many2one("account.period", "Period")

    description = fields.Text('Description')

    @api.depends('cgst_amount', 'sgst_amount', 'igst_amount')
    def _compute_total_tax_amount(self):
        for record in self:
            record.total_tax_amount = record.cgst_amount + record.sgst_amount + record.igst_amount

    @api.model
    def read_reimbursement_data_by_id(self, data):
        op_data = False
        if 'id' in data and data['id']:
            op_data = self.env['employee.reimbursement.details'].search_read([('id', '=', int(data['id']))], ['id', 'reimbursement_id', 'bill_number', 'invoice_date', 'cgst_amount', 'sgst_amount', 'igst_amount', 'total_amount', 'total_tax_amount', 'status', 'payment_status', 'bill_attachment_file_name', 'is_gst_applicable', 'customer_name', 'customer_gst_number', 'customer_address', 'description', 'is_rent', 'tds_amount'])
            for op_obj in op_data:
                op_obj['model'] = 'employee.reimbursement.details'
                op_obj['field'] = 'bill_attachment_file'
                op_obj['gst_items_data'] = self.env['reimbursement.gst.items'].sudo().search_read([('reimbursement_id', '=', int(data['id']))], ['id', 'item_description', 'item_cgst_amount', 'item_sgst_amount', 'item_igst_amount', 'item_total_amount'])
                # logging.info(op_obj['gst_items_data'])
        return op_data

    @api.model
    def clone_reimbursement_data(self, reimburse_ids):
        for reimburse_id in reimburse_ids:
            self.env['employee.reimbursement.details'].browse(int(reimburse_id)).with_context(**{'copy_data': True}).copy()
        return True

    @api.model
    def delete_reimbursement_data(self, reimburse_id):
        self.env['reimbursement.gst.items'].sudo().search([('reimbursement_id', '=', reimburse_id)]).unlink()
        self.env['employee.reimbursement.details'].browse(int(reimburse_id)).unlink()
        return True

    @api.returns('self', lambda value: value.id)
    def copy(self, default=None):
        default = dict(default or {})
        default['reimbursement_id'] = self.env['ir.sequence'].next_by_code('employee.reimbursement.sequence')
        default['invoice_date'] = datetime.datetime.utcnow()
        default['submitted_datetime'] = False
        default['approved_datetime'] = False
        default['rejected_datetime'] = False
        default['payment_processed_datetime'] = False
        default['tax_processed_datetime'] = False
        default['status'] = 'Initiated'
        default['payment_status'] = 'Initiated'
        default['tax_status'] = 'Not Filed'
        # default['invoice_date'] = False
        # default['bill_number'] = False
        default['bill_attachment_file'] = False
        default['bill_attachment_file_name'] = False
        # default['cgst_amount'] = False
        # default['sgst_amount'] = False
        # default['igst_amount'] = False
        # default['total_amount'] = False
        # default['tds_amount'] = False
        # default['total_tax_amount'] = False
        default['tax_submitted_period'] = False
        default['fiscalyear_id'] = False
        default['fiscalperiod_id'] = False
        res = super(employee_reimbursement_details, self).copy(default)
        reimburse_lines = self.env['reimbursement.gst.items'].search([('reimbursement_id', '=', self.id)])
        if reimburse_lines and len(reimburse_lines):
            for reimburse_line in reimburse_lines:
                reimburse_line.copy({'reimbursement_id': res.id})
        return res

    @api.model
    def get_reimbursement_tree_view_data(self, data):
        queryCondition = ""
        if not data:
            data = dict()
        query = """
            SELECT erd.id, reimbursement_id, customer_name, description,
            COALESCE(NULLIF(CONCAT_WS(' ', ep.first_name, ep.middle_name, ep.last_name), ''), 'Paid By Company') as employee_name,  
            erd.bill_number, to_char(erd.invoice_date, 'DD/MM/YYYY') as invoice_date, CONCAT(rs.symbol, ' ', ROUND(erd.total_amount, 2)::text) total_amount, 
            CONCAT(rs.symbol, ' ', ROUND(erd.tds_amount, 2)::text) tds_amount, 
            erd.status, erd.payment_status, erd.tax_status, to_char(erd.create_date, 'DD/MM/YYYY') as create_date
            , to_char(erd.approved_datetime, 'DD/MM/YYYY') as approved_date
            FROM employee_reimbursement_details erd
            LEFT JOIN employee_profile ep ON ep.id = erd.employee_id
            LEFT JOIN res_currency rs ON rs.name = 'INR'
            LEFT JOIN account_period ap ON ap.id = erd.tax_submitted_period
            WHERE 1=1 
        """
        query = query + ' %(where)s'
        search_data = self.env['employee.reimbursement.details']._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(search_data, int) and not isinstance(search_data, list):
            from_clause, where_clause, where_clause_params = search_data.get_sql()
            # where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause, 'erd')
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
            if re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) >= 1:
                queryCondition = ''
                filter_dict = literal_eval(search_dict)
                if 'global_search_value' in filter_dict and filter_dict['global_search_value']:
                    queryCondition += ''' and (CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name)::text ilike '%s'
                                        OR CONCAT_WS(' ', ep.first_name, ep.last_name)::text ilike '%s'
                                        OR to_char(erd.invoice_date,'DD/MM/YYYY') ilike '%s'
                                        OR erd.status::text ilike '%s'
                                        --OR erd.payment_status::text ilike '%s'
                                        --OR erd.tax_status::text ilike '%s'
                                        OR erd.bill_number::text ilike '%s'
                                        OR CONCAT(rs.symbol, ' ', ROUND(erd.total_amount, 2)::text) ilike '%s'
                                        OR erd.reimbursement_id::text ilike '%s'
                                        OR erd.description::text ilike '%s'
                                        OR erd.customer_name::text ilike '%s'
                                        )
                              ''' % ('%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%')
                if 'payment_type' in filter_dict and filter_dict['payment_type']:
                    queryCondition += """ AND (erd.payment_status = '"""+filter_dict['payment_type']+"""')"""
                if 'tax_type' in filter_dict and filter_dict['tax_type']:
                    queryCondition += """ AND (erd.tax_status = '"""+filter_dict['tax_type']+"""')"""
                if 'filter_date' in filter_dict and filter_dict['filter_date'] and 'date_filter_applies_on' in filter_dict and filter_dict['date_filter_applies_on']:
                    if filter_dict['date_filter_applies_on'] == 'Payment':
                        queryCondition += """ AND (to_char(erd.payment_date, 'MM/YYYY') = '"""+filter_dict['filter_date']+"""')"""
                    if filter_dict['date_filter_applies_on'] == 'Tax':
                        queryCondition += """ AND (ap.name = '"""+filter_dict['filter_date']+"""')"""
                if 'status_filter' in filter_dict and filter_dict['status_filter']:
                    status_filter = filter_dict['status_filter']
                    if 'All' in status_filter:
                        status_filter = []
                        queryCondition += ''' AND (erd.status != 'Rejected') '''
                    elif 'Rejected' in status_filter:
                        status_filter = []
                        queryCondition += ''' AND (erd.status = 'Rejected') '''
                    else:
                        queryCondition += ''' AND ( '''
                        if 'Initiated' in status_filter:
                            queryCondition += ''' (erd.status = 'Initiated') or'''
                        if 'Submitted' in status_filter:
                            queryCondition += ''' (erd.status = 'Submitted') or'''
                        if 'Approved' in status_filter:
                            queryCondition += ''' (erd.status = 'Approved') '''
                        queryCondition = queryCondition.strip('or')
                        queryCondition += ''' ) AND (erd.status != 'Rejected')'''
        if data['length'] == -1:
            queryOrder = ''' ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        data = self.execute_tree_view(query, queryCondition, queryOrder)
        form_action_id = self.env['ir.actions.client'].sudo().search([('tag', '=', 'hr.xploria.employee.reimbursement.form.view'), ('context', '=', '{}')])
        data['form_action_id'] = form_action_id.id if form_action_id else False
        return data

    @api.model
    def execute_tree_view(self, query, queryCondition, queryOrder):
        cr = self.env.cr
        cr.execute('''select count(*) from (''' + query + queryCondition + ''')main''')
        count = cr.fetchone()
        cr.execute(query + queryCondition + queryOrder)
        data = cr.fetchall()
        result = {'count': count and count[0], 'data': data}
        return result

    @api.model
    def process_reimburse_payment(self, ids, payment_date, payment_description):
        self.env['employee.reimbursement.details'].browse(ids).write({'payment_status': 'Reimbursed', 'payment_processed_datetime': datetime.datetime.utcnow(), 'payment_date': datetime.datetime.strptime(payment_date, "%d/%m/%Y"), 'payment_comments': payment_description})
        return True

    @api.model
    def process_reimburse_tax(self, ids, period_id, tax_description, tax_status):
        reimbursement_id = []
        for id in ids:
            reimbursement_obj = self.env['employee.reimbursement.details'].search_read([('id', '=', int(id)), ('tax_status', '=', 'Not Applicable')], ['reimbursement_id'])
            if reimbursement_obj:
                reimbursement_id.append(reimbursement_obj[0]['reimbursement_id'])
        if reimbursement_id:
            error_message = 'Below Reimbursements are Marked as Not Applicable : '
            for i in reimbursement_id:
                error_message += '<li>'+i + '</li>'
            return {'status': 'Error', 'error_message': error_message}
        self.env['employee.reimbursement.details'].browse(ids).write({'tax_status': tax_status, 'tax_processed_datetime': datetime.datetime.utcnow(), 'tax_comments': tax_description, 'tax_submitted_period': period_id})  # , 'tax_filed_date': datetime.datetime.strptime(tax_filed_date, "%d/%m/%Y")
        return {'status': 'Success'}

    @api.model
    def get_pending_approval_reimbursement_count(self):
        cr = self._cr
        cr.execute("""SELECT COUNT(id)
            FROM employee_reimbursement_details
            WHERE status = 'Submitted' AND company_id = {0};""".format(self.env.user.company_id.id))
        reimburse_count = cr.fetchone()
        if reimburse_count:
            reimburse_count = reimburse_count[0]
        else:
            reimburse_count = 0
        return reimburse_count

    @api.model
    def read_pending_reimbursement_data(self, data):
        currObj = self.env['res.currency'].sudo().with_context(active_test=False).search([('name', '=', 'INR')])
        op_data = self.env['employee.reimbursement.details'].search_read([('employee_id', '=', int(data['employee_id'])), ('payment_status', '=', 'Initiated')], ['id', 'reimbursement_id', 'bill_number', 'invoice_date', 'cgst_amount', 'sgst_amount', 'igst_amount', 'total_amount', 'total_tax_amount', 'status', 'payment_status', 'bill_attachment_file_name', 'is_gst_applicable', 'customer_name', 'customer_gst_number', 'customer_address', 'description', 'employee_id', 'tds_amount', 'is_rent'])
        for reimburse_data in op_data:
            empObj = self.env['employee.profile'].search_read([('id', '=', reimburse_data['employee_id'][0])], ['name', 'employee_internal_id'])
            reimburse_data['employee_details'] = empObj[0]['name'] + ' (' + empObj[0]['employee_internal_id'] + ')'
            reimburse_data['total_amount'] = currObj.symbol + ' ' + str("%.2f" % reimburse_data['total_amount'])
        return op_data

    @api.model
    def read_submitted_reimbursement_data(self):
        op_data = self.env['employee.reimbursement.details'].search_read([('status', '=', 'Submitted'), ('payment_status', '=', 'Initiated')], ['id', 'reimbursement_id', 'bill_number', 'invoice_date', 'cgst_amount', 'sgst_amount', 'igst_amount', 'total_amount', 'total_tax_amount', 'status', 'payment_status', 'bill_attachment_file_name', 'is_gst_applicable', 'customer_name', 'customer_gst_number', 'customer_address', 'employee_id', 'description', 'tds_amount', 'is_rent'])
        currObj = self.env['res.currency'].sudo().with_context(active_test=False).search([('name', '=', 'INR')])
        for op_obj in op_data:
            if op_obj['employee_id']:
                empObj = self.env['employee.profile'].search_read([('id', '=', op_obj['employee_id'][0])], ['name', 'employee_internal_id'])
                op_obj['employee_details'] = empObj[0]['name'] + ' (' + empObj[0]['employee_internal_id'] + ')'
            else:
                op_obj['employee_details'] = 'Paid by Company'
            op_obj['total_amount'] = currObj.symbol + ' ' + str("%.2f" % op_obj['total_amount'])
        return op_data

    @api.model
    def save_reimbursement_data(self, data):
        items_data = data.pop('items_data')
        if 'deleted_rows' in data:
            deleted_rows = data.pop('deleted_rows')
            self.env['reimbursement.gst.items'].delete_gst_item_details(deleted_rows)
        if not data['id']:
            data['invoice_date'] = datetime.datetime.strptime(data['invoice_date'], "%d/%m/%Y")
            reimbursementObj = self.env['employee.reimbursement.details'].create(data)
        else:
            data['invoice_date'] = datetime.datetime.strptime(data['invoice_date'], "%d/%m/%Y")
            reimbursementObj = self.env['employee.reimbursement.details'].browse(int(data['id']))
            reimbursementObj.write(data)
        # logging.info(reimbursementObj.id)
        # logging.info(items_data)
        self.env['reimbursement.gst.items'].save_gst_item_details(reimbursementObj.id, items_data)
        return reimbursementObj.id

    @api.model
    def create(self, vals):
        if vals and 'status' in vals:
            if vals['status'] == 'Submitted':
                vals['submitted_datetime'] = datetime.datetime.utcnow()
        if 'reimbursement_id' not in vals:
            vals['reimbursement_id'] = self.env['ir.sequence'].next_by_code('employee.reimbursement.sequence')
        if 'is_gst_applicable' in vals and not vals['is_gst_applicable']:
            vals['tax_status'] = 'Not Applicable'
        if 'is_gst_applicable' in vals and vals['is_gst_applicable']:
            vals['tax_status'] = 'Not Filed'
        if 'invoice_date' in vals and vals['invoice_date']:
            periodObj = self.env['account.period'].find(vals['invoice_date'])
            fiscalyearObj = self.env['account.fiscalyear'].get_current_fiscalyear(vals['invoice_date'])
            vals['fiscalyear_id'] = fiscalyearObj.id
            vals['fiscalperiod_id'] = periodObj.id
        return super(employee_reimbursement_details, self).create(vals)

    def write(self, vals):
        for seq in self:
            if vals and 'status' in vals:
                if vals['status'] == 'Submitted':
                    vals['submitted_datetime'] = datetime.datetime.utcnow()
            if 'is_gst_applicable' in vals and not vals['is_gst_applicable']:
                vals['tax_status'] = 'Not Applicable'
            if 'is_gst_applicable' in vals and vals['is_gst_applicable']:
                vals['tax_status'] = 'Not Filed'
            if 'invoice_date' in vals and vals['invoice_date']:
                periodObj = self.env['account.period'].find(vals['invoice_date'])
                fiscalyearObj = self.env['account.fiscalyear'].get_current_fiscalyear(vals['invoice_date'])
                vals['fiscalyear_id'] = fiscalyearObj.id
                vals['fiscalperiod_id'] = periodObj.id
        employee_profile_obj = super(employee_reimbursement_details, self).write(vals)
        return employee_profile_obj

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        result = super(employee_reimbursement_details, self).read(fields=fields, load=load)
        for reimbursement_obj in result:
            if 'invoice_date' in reimbursement_obj and reimbursement_obj['invoice_date']:
                reimbursement_obj['invoice_date'] = reimbursement_obj['invoice_date'].strftime("%d/%m/%Y")
            else:
                reimbursement_obj['invoice_date'] = None
            if 'submitted_datetime' in reimbursement_obj and reimbursement_obj['submitted_datetime']:
                reimbursement_obj['submitted_datetime'] = reimbursement_obj['submitted_datetime'].strftime("%d/%m/%Y")
            else:
                reimbursement_obj['submitted_datetime'] = None
            if 'approved_datetime' in reimbursement_obj and reimbursement_obj['approved_datetime']:
                reimbursement_obj['approved_datetime'] = reimbursement_obj['approved_datetime'].strftime("%d/%m/%Y")
            else:
                reimbursement_obj['approved_datetime'] = None
            if 'rejected_datetime' in reimbursement_obj and reimbursement_obj['rejected_datetime']:
                reimbursement_obj['rejected_datetime'] = reimbursement_obj['rejected_datetime'].strftime("%d/%m/%Y")
            else:
                reimbursement_obj['rejected_datetime'] = None
            if 'bill_attachment_file' in reimbursement_obj and reimbursement_obj['bill_attachment_file']:
                reimbursement_obj['bill_attachment_file'] = reimbursement_obj['bill_attachment_file'].decode()
                if 'id' in reimbursement_obj and reimbursement_obj['id']:
                    reimbursement_obj['bill_attachment_file_size'] = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.reimbursement.details'), ('res_id', '=', int(reimbursement_obj['id'])), ('res_field', '=', 'bill_attachment_file')], ['file_size'])
                    reimbursement_obj['bill_attachment_file_size'] = reimbursement_obj['bill_attachment_file_size'][0]['file_size'] if reimbursement_obj['bill_attachment_file_size'] and reimbursement_obj['bill_attachment_file_size'][0] else ''
        return result

    @api.model
    def approve_reimbursement_data(self, reimburse_ids):
        for reimburse_id in reimburse_ids:
            self.env['employee.reimbursement.details'].browse(int(reimburse_id)).write({'status': 'Approved', 'approved_datetime': datetime.datetime.utcnow()})
            self.send_reimbursement_approval_mail(reimburse_id)
        return True

    @api.model
    def send_reimbursement_approval_mail(self, reimburse_id):
        # cr = self.env.cr
        # context = dict(self.env.context)
        dataObj = {}
        # emailObj = False
        reimburseObj = self.env['employee.reimbursement.details'].browse(reimburse_id)
        employee_mail = reimburseObj.employee_id.email
        sender_name = reimburseObj.employee_id.name
        receiver_mail = tools.formataddr((sender_name, employee_mail or u"False"))
        # admin_email_list = EmailConfig.getAdminEmail(self, cr)
        if employee_mail:
            mail_corres_obj = self.env['employee.mail.correspondence']
            # mail_server_result = EmailConfig.get_server_config(self, cr)
            dataObj.update({'empObj': reimburseObj.employee_id, 'reimburseObj': reimburseObj})
            # Email To Employees
            employee_initiation_template = self.env['email.template'].search_read([('name', '=', 'Reimbursement Approval')], ['email_subject', 'email_body'])
            if employee_initiation_template and employee_initiation_template[0]:
                email_body = employee_initiation_template[0]['email_body']
                email_subject = employee_initiation_template[0]['email_subject']
            else:
                email_body = ''
                email_subject = ''
            if email_body:
                email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Reimbursement Approval')
                email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Reimbursement Approval')
                emailObj = mail_corres_obj.send_automated_email(email_subject, email_body, receiver_mail, '', reimburseObj.employee_id)
            # if emailObj:
            #     #emailObj.send()
            return True
        else:
            return True

    @api.model
    def reject_reimbursement_data(self, reimburse_ids):
        for reimburse_id in reimburse_ids:
            self.env['employee.reimbursement.details'].browse(int(reimburse_id)).write({'status': 'Rejected', 'rejected_datetime': datetime.datetime.utcnow()})
            self.send_reimbursement_rejection_mail(reimburse_id)
        return True

    @api.model
    def send_reimbursement_rejection_mail(self, reimburse_id):
        # cr = self.env.cr
        # context = dict(self.env.context)
        dataObj = {}
        # emailObj = False
        reimburseObj = self.env['employee.reimbursement.details'].browse(reimburse_id)
        employee_mail = reimburseObj.employee_id.email
        sender_name = reimburseObj.employee_id.name
        receiver_mail = tools.formataddr((sender_name, employee_mail or u"False"))
        if employee_mail:
            mail_corres_obj = self.env['employee.mail.correspondence']
            # mail_server_result = EmailConfig.get_server_config(self, cr)
            dataObj.update({'empObj': reimburseObj.employee_id, 'reimburseObj': reimburseObj})
            # Email To Employees
            employee_initiation_template = self.env['email.template'].search_read([('name', '=', 'Reimbursement Rejection')], ['email_subject', 'email_body'])
            if employee_initiation_template and employee_initiation_template[0]:
                email_body = employee_initiation_template[0]['email_body']
                email_subject = employee_initiation_template[0]['email_subject']
            else:
                email_body = ''
                email_subject = ''
            if email_body:
                email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Reimbursement Rejection')
                email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Reimbursement Rejection')
                emailObj = mail_corres_obj.send_automated_email(email_subject, email_body, receiver_mail, '', reimburseObj.employee_id)
            # if emailObj:
            #     emailObj.send()
            return True
        else:
            return True

    @api.model
    def download_filtered_reimbursement_data(self, filter_dict):
        cr = self._cr
        query = """
            SELECT erd.id, reimbursement_id, 
            COALESCE(NULLIF(CONCAT_WS(' ', ep.first_name, ep.middle_name, ep.last_name), ''), 'Paid By Company') as employee_name,  
            erd.bill_number, erd.invoice_date, erd.create_date, erd.approved_datetime as approved_date, -- to_char(erd.invoice_date, 'DD/MM/YYYY') as invoice_date, 
            CONCAT(rs.symbol, ' ', ROUND(erd.total_amount, 2)::text) total_amount, 
            erd.description, tax_ap.name as tax_submitted_period,
            erd.status, erd.payment_status, erd.tax_status, 
            CONCAT(rs.symbol, ' ', ROUND(erd.cgst_amount, 2)::text) cgst_amount,
            CONCAT(rs.symbol, ' ', ROUND(erd.sgst_amount, 2)::text) sgst_amount,
            CONCAT(rs.symbol, ' ', ROUND(erd.igst_amount, 2)::text) igst_amount,
            CONCAT(rs.symbol, ' ', ROUND(erd.total_tax_amount, 2)::text) total_tax_amount,
            erd.customer_name, erd.customer_gst_number, erd.customer_address, erd.status, 
            erd.payment_status, erd.tax_status
            FROM employee_reimbursement_details erd
            LEFT JOIN employee_profile ep ON ep.id = erd.employee_id
            LEFT JOIN res_currency rs ON rs.name = 'INR'
            LEFT JOIN account_period tax_ap ON tax_ap.id = erd.tax_submitted_period
            WHERE 1=1 
        """
        query = query + ' %(where)s'
        search_data = self.env['employee.reimbursement.details']._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(search_data, int) and not isinstance(search_data, list):
            from_clause, where_clause, where_clause_params = search_data.get_sql()
            # where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause, 'erd')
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
        queryCondition = ''
        if 'payment_type' in filter_dict and filter_dict['payment_type']:
            queryCondition += """ AND (erd.payment_status = '""" + filter_dict['payment_type'] + """')"""
        if 'tax_type' in filter_dict and filter_dict['tax_type']:
            queryCondition += """ AND (erd.tax_status = '""" + filter_dict['tax_type'] + """')"""
        if 'filter_date' in filter_dict and filter_dict['filter_date'] and 'date_filter_applies_on' in filter_dict and filter_dict['date_filter_applies_on']:
            if filter_dict['date_filter_applies_on'] == 'Payment':
                queryCondition += """ AND (to_char(erd.payment_date, 'MM/YYYY') = '""" + filter_dict['filter_date'] + """')"""
            if filter_dict['date_filter_applies_on'] == 'Tax':
                queryCondition += """ AND (ap.name = '""" + filter_dict['filter_date'] + """')"""
        if 'status_filter' in filter_dict and filter_dict['status_filter']:
            status_filter = filter_dict['status_filter']
            if 'All' in status_filter:
                status_filter = []
            else:
                queryCondition += ''' AND ( '''
                if 'Initiated' in status_filter:
                    queryCondition += ''' (erd.status = 'Initiated') or'''
                if 'Submitted' in status_filter:
                    queryCondition += ''' (erd.status = 'Submitted') or'''
                if 'Approved' in status_filter:
                    queryCondition += ''' (erd.status = 'Approved') '''
                queryCondition = queryCondition.strip('or')
                queryCondition += ''' ) '''
        cr.execute(query + queryCondition)
        reimburse_export_data = cr.dictfetchall()

        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data, {'default_date_format': 'dd/mm/yyyy'})
        sheet1 = wbk.add_worksheet("Reimbursement Data")
        sheet1.show_grid = False

        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_dict = {'text_wrap': True, 'valign': 'vleft', 'border': 1}
        number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1}
        # merge_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'border': 1, 'bold': True}
        merge_number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1, 'bold': True}

        header_format = wbk.add_format(headers_style_dict_center)
        normal_style = wbk.add_format(normal_dict)
        number_style = wbk.add_format(number_dict)
        # merge_style = wbk.add_format(merge_dict)
        merge_number_style = wbk.add_format(merge_number_dict)

        number_style.num_format = '##,##,##,##,##,###0.00'
        merge_number_style.num_format = '##,##,##,##,##,###0.00'

        sheet1.set_column(0, 0, 25)
        sheet1.set_column(1, 1, 20)
        sheet1.set_column(2, 2, 20)
        sheet1.set_column(3, 3, 25)
        sheet1.set_column(4, 4, 20)
        sheet1.set_column(5, 14, 20)
        s3 = 0

        sheet1.write(s3, 0, "Reimbursement ID", header_format)
        sheet1.write(s3, 1, "Employee Name", header_format)
        sheet1.write(s3, 2, "Invoice Number", header_format)
        sheet1.write(s3, 3, "Invoice Date", header_format)
        sheet1.write(s3, 4, "Creation Date", header_format)
        sheet1.write(s3, 5, "Approved Date", header_format)
        sheet1.write(s3, 6, "Customer Name", header_format)
        sheet1.write(s3, 7, "Customer GSTIN No", header_format)
        sheet1.write(s3, 8, "Customer Address", header_format)
        sheet1.write(s3, 9, "CGST Amount", header_format)
        sheet1.write(s3, 10, "SGST Amount", header_format)
        sheet1.write(s3, 11, "IGST Amount", header_format)
        sheet1.write(s3, 12, "Total Tax Amount", header_format)
        sheet1.write(s3, 13, "Total Amount", header_format)
        sheet1.write(s3, 14, "Status", header_format)
        sheet1.write(s3, 15, "Payment Status", header_format)
        sheet1.write(s3, 16, "Tax Status", header_format)

        s3 = 1

        for value in reimburse_export_data:
            invoice_date = self.env['employee.mail.correspondence'].custom_strftime('{S} %B %Y', value['invoice_date'])
            create_date = self.env['employee.mail.correspondence'].custom_strftime('{S} %B %Y', value['create_date'])
            approved_date = self.env['employee.mail.correspondence'].custom_strftime('{S} %B %Y', value['approved_date'])
            clean = re.compile('<.*?>')
            invoice_date = re.sub(clean, '', invoice_date)
            create_date = re.sub(clean, '', create_date)
            approved_date = re.sub(clean, '', approved_date)
            sheet1.write(s3, 0, value['reimbursement_id'], normal_style)
            sheet1.write(s3, 1, value['employee_name'], normal_style)
            sheet1.write(s3, 2, value['bill_number'], normal_style)
            sheet1.write(s3, 3, invoice_date, normal_style)
            sheet1.write(s3, 4, create_date, normal_style)
            sheet1.write(s3, 5, approved_date, normal_style)
            sheet1.write(s3, 6, value['customer_name'], normal_style)
            sheet1.write(s3, 7, value['customer_gst_number'], normal_style)
            sheet1.write(s3, 8, value['customer_address'], normal_style)
            sheet1.write(s3, 9, value['cgst_amount'], number_style)  # self.env['employee.mail.correspondence'].format_money_value(float(value['cgst_amount'])), number_style)
            sheet1.write(s3, 10, value['sgst_amount'], number_style)  # self.env['employee.mail.correspondence'].format_money_value(float(value['sgst_amount'])), number_style)
            sheet1.write(s3, 11, value['igst_amount'], number_style)  # self.env['employee.mail.correspondence'].format_money_value(float(value['igst_amount'])), number_style)
            sheet1.write(s3, 12, value['total_tax_amount'], number_style)  # self.env['employee.mail.correspondence'].format_money_value(float(value['total_tax_amount'])), number_style)
            sheet1.write(s3, 13, value['total_amount'], number_style)  # self.env['employee.mail.correspondence'].format_money_value(float(value['total_amount'])), number_style)
            sheet1.write(s3, 14, value['status'], normal_style)
            sheet1.write(s3, 15, value['payment_status'], normal_style)
            sheet1.write(s3, 16, value['tax_status'], normal_style)
            s3 += 1

        wbk.close()
        out = base64.encodestring(file_data.getvalue())
        return {'filecontent': out, 'filename': "Reimbursement Export Data.xlsx"}

    @api.model
    def download_approved_reimbursement_fiscal_data(self, year_id):
        cr = self._cr
        file_data = BytesIO()
        fiscalyearObj = self.env['account.fiscalyear'].browse(int(year_id))
        wbk = xlsxwriter.Workbook(file_data, {'default_date_format': 'dd/mm/yyyy'})
        sheet1 = wbk.add_worksheet("Reimbursement Data")

        base_url = self.env['ir.config_parameter'].sudo().get_param('web.base.url')

        sheet1.show_grid = False
        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_dict = {'text_wrap': True, 'valign': 'vleft', 'border': 1}
        number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1}
        merge_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'border': 1, 'bold': True}
        merge_number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1, 'bold': True}

        merge_number_dict1 = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1, 'bold': True, 'bg_color': '#79F589'}
        merge_number_dict2 = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1, 'bold': True, 'bg_color': '#C52CD4'}
        merge_number_dict3 = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1, 'bold': True, 'bg_color': '#3D40EB'}

        merge_number_style1 = wbk.add_format(merge_number_dict1)
        merge_number_style2 = wbk.add_format(merge_number_dict2)
        merge_number_style3 = wbk.add_format(merge_number_dict3)

        merge_number_style1.num_format = '##,##,##,##,##,###0.00'
        merge_number_style2.num_format = '##,##,##,##,##,###0.00'
        merge_number_style3.num_format = '##,##,##,##,##,###0.00'

        normal_dict1 = {'text_wrap': True, 'valign': 'vleft', 'border': 1, 'bg_color': '#79F589'}
        normal_dict2 = {'text_wrap': True, 'valign': 'vleft', 'border': 1, 'bg_color': '#C52CD4'}
        normal_dict3 = {'text_wrap': True, 'valign': 'vleft', 'border': 1, 'bg_color': '#3D40EB'}

        normal_style1 = wbk.add_format(normal_dict1)
        normal_style2 = wbk.add_format(normal_dict2)
        normal_style3 = wbk.add_format(normal_dict3)

        merge_dict1 = {'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'border': 1, 'bold': True, 'bg_color': '#79F589'}
        merge_dict2 = {'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'border': 1, 'bold': True, 'bg_color': '#C52CD4'}
        merge_dict3 = {'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'border': 1, 'bold': True, 'bg_color': '#3D40EB'}

        merge_style1 = wbk.add_format(merge_dict1)
        merge_style2 = wbk.add_format(merge_dict2)
        merge_style3 = wbk.add_format(merge_dict3)

        header_format = wbk.add_format(headers_style_dict_center)
        normal_style = wbk.add_format(normal_dict)
        number_style = wbk.add_format(number_dict)
        merge_style = wbk.add_format(merge_dict)
        merge_number_style = wbk.add_format(merge_number_dict)

        number_style.num_format = '##,##,##,##,##,###0.00'
        merge_number_style.num_format = '##,##,##,##,##,###0.00'

        sheet1.set_column(0, 0, 25)
        sheet1.set_column(1, 1, 20)
        sheet1.set_column(2, 2, 20)
        sheet1.set_column(3, 3, 25)
        sheet1.set_column(4, 6, 20)
        sheet1.set_column(6, 6, 50)
        sheet1.set_column(7, 11, 20)
        sheet1.set_column(12, 12, 30)
        cr.execute(""" 
            WITH tab AS 
            (
                SELECT DISTINCT ON (2) erd.id, erd.reimbursement_id, ep.employee_internal_id, COALESCE(NULLIF(CONCAT_WS(' ', ep.first_name, ep.middle_name, ep.last_name), ''), 'Paid By Company') as employee_name, 
                TO_CHAR(erd.invoice_date, 'MM/YYYY') period, TO_CHAR(erd.payment_date, 'MM/YYYY') payment_period,
                erd.invoice_date, erd.description, erd.customer_name, erd.customer_gst_number, erd.bill_number,
                erd.cgst_amount, erd.sgst_amount, erd.igst_amount, erd.total_amount, erd.payment_date, erd.payment_comments, erd.bill_attachment_file_name
                FROM employee_reimbursement_details erd
                JOIN employee_profile ep ON ep.id = erd.employee_id
                LEFT JOIN account_fiscalyear af ON af.date_start <= erd.payment_date AND af.date_stop >= erd.payment_date
                WHERE payment_date is not null AND erd.status='Approved' AND af.id = {0} AND erd.company_id = {1}
                UNION ALL
                SELECT DISTINCT ON (2) erd.id, erd.reimbursement_id, customer_name, customer_name, TO_CHAR(erd.invoice_date, 'MM/YYYY') period, TO_CHAR(erd.payment_date, 'MM/YYYY') payment_period,
                erd.invoice_date, erd.description, erd.customer_name, erd.customer_gst_number, erd.bill_number,
                erd.cgst_amount, erd.sgst_amount, erd.igst_amount, erd.total_amount, erd.payment_date, erd.payment_comments, erd.bill_attachment_file_name
                FROM employee_reimbursement_details erd
                LEFT JOIN account_fiscalyear af ON af.date_start <= erd.payment_date AND af.date_stop >= erd.payment_date
                WHERE payment_date is not null AND erd.status='Approved' AND erd.employee_id is null AND af.id = {0} AND erd.company_id = {1}
            )
            SELECT 'z' sorting_column, reimbursement_id, id::text, employee_name, employee_internal_id, period, invoice_date, payment_period, payment_date,
            description, cgst_amount, sgst_amount, igst_amount, total_amount, payment_comments, bill_attachment_file_name, bill_number
            FROM tab
            
            UNION ALL
            
            SELECT 'zz', '', '', employee_name, employee_internal_id, '', null, payment_period, null, '', SUM(cgst_amount), SUM(sgst_amount), SUM(igst_amount), SUM(total_amount), '', null, null
            FROM tab
            GROUP BY payment_period, employee_name, employee_internal_id
            
            UNION ALL
            
            SELECT 'zzz', '', '', '', 'zzzzzz', '', null, payment_period, null, '', SUM(cgst_amount), SUM(sgst_amount), SUM(igst_amount), SUM(total_amount), '', null, null
            FROM tab
            GROUP BY payment_period
            
            UNION ALL
            
            SELECT 'zzzz', '', '', '', 'zzzzz', '', null, 'zzzz', null, '', SUM(cgst_amount), SUM(sgst_amount), SUM(igst_amount), SUM(total_amount), '', null, null
            FROM tab
            
            ORDER BY 8, 5, 1;
        """.format(year_id, self.env.user.company_id.id))
        reimbursement_data = cr.fetchall()

        s3 = 0

        sheet1.write(s3, 0, "Reimbursement ID", header_format)
        sheet1.write(s3, 1, "Employee Name", header_format)
        sheet1.write(s3, 2, "Employee ID", header_format)
        sheet1.write(s3, 3, "Payment Date", header_format)
        sheet1.write(s3, 4, "Invoice Date", header_format)
        sheet1.write(s3, 5, "Invoice No", header_format)
        sheet1.write(s3, 6, "Description", header_format)
        sheet1.write(s3, 7, "CGST", header_format)
        sheet1.write(s3, 8, "SGST", header_format)
        sheet1.write(s3, 9, "IGST", header_format)
        sheet1.write(s3, 10, "Total Turnover", header_format)
        sheet1.write(s3, 11, "Payment Comments", header_format)
        sheet1.write(s3, 12, "Document Link", header_format)

        s3 = 1
        for data in reimbursement_data:
            invoice_date = self.env['employee.mail.correspondence'].custom_strftime('{S} %B %Y', data[6])
            clean = re.compile('<.*?>')
            invoice_date = re.sub(clean, '', invoice_date)
            payment_date = self.env['employee.mail.correspondence'].custom_strftime('{S} %B %Y', data[8])
            clean = re.compile('<.*?>')
            payment_date = re.sub(clean, '', payment_date)
            if data[0] == 'z':
                sheet1.write(s3, 0, data[1], normal_style)
                sheet1.write(s3, 1, data[3], normal_style)
                sheet1.write(s3, 2, data[4], normal_style)
                sheet1.write(s3, 3, payment_date, normal_style)
                sheet1.write(s3, 4, invoice_date, normal_style)
                sheet1.write(s3, 5, data[16], normal_style)
                sheet1.write(s3, 6, data[9], normal_style)

                sheet1.write(s3, 7, data[10], number_style)
                sheet1.write(s3, 8, data[11], number_style)
                sheet1.write(s3, 9, data[12], number_style)
                sheet1.write(s3, 10, data[13], number_style)
                sheet1.write(s3, 11, data[14], normal_style)
                if data[15]:
                    message_bytes = str(data[2]).encode('ascii')
                    base64_bytes = base64.b64encode(message_bytes)
                    reimbursement_id_encoded = base64_bytes.decode('ascii')
                    download_url = '/download_reimbursement_file/' + str(reimbursement_id_encoded)
                    sheet1.write(s3, 12, base_url+download_url, normal_style)
            elif data[0] == 'zz':
                sheet1.merge_range(s3, 0, s3, 6, 'Total for Employee - ' + data[3], merge_style1)
                sheet1.write(s3, 7, data[10], merge_number_style1)
                sheet1.write(s3, 8, data[11], merge_number_style1)
                sheet1.write(s3, 9, data[12], merge_number_style1)
                sheet1.write(s3, 10, data[13], merge_number_style1)
                sheet1.write(s3, 11, '', normal_style1)
                sheet1.write(s3, 12, '', normal_style1)
            elif data[0] == 'zzz':
                sheet1.merge_range(s3, 0, s3, 6, 'Total for Month - ' + data[7], merge_style2)
                sheet1.write(s3, 7, data[10], merge_number_style2)
                sheet1.write(s3, 8, data[11], merge_number_style2)
                sheet1.write(s3, 9, data[12], merge_number_style2)
                sheet1.write(s3, 10, data[13], merge_number_style2)
                sheet1.write(s3, 11, '', normal_style2)
                sheet1.write(s3, 12, '', normal_style2)
                s3 = s3+1
            elif data[0] == 'zzzz':
                sheet1.merge_range(s3, 0, s3, 6, 'Total', merge_style3)
                sheet1.write(s3, 7, data[10], merge_number_style3)
                sheet1.write(s3, 8, data[11], merge_number_style3)
                sheet1.write(s3, 9, data[12], merge_number_style3)
                sheet1.write(s3, 10, data[13], merge_number_style3)
                sheet1.write(s3, 11, '', normal_style3)
                sheet1.write(s3, 12, '', normal_style3)
            s3 = s3+1
        wbk.close()
        out = base64.encodestring(file_data.getvalue())
        return {'filecontent': out, 'filename': "Reimbursement Data for Year - {0}.xlsx".format(fiscalyearObj.code)}

    @api.model
    def download_approved_reimbursement_data(self, period_id):
        cr = self._cr
        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data, {'default_date_format': 'dd/mm/yyyy'})
        sheet1 = wbk.add_worksheet("Reimbursement Data")
        sheet1.show_grid = False

        query = """
            WITH tab AS 
                (
                SELECT ap.name period, 'Purchase' as type, erd.invoice_date, erd.create_date, erd.approved_datetime as approved_date, erd.description, erd.customer_name, erd.customer_gst_number, erd.bill_number,
                erd.cgst_amount, erd.sgst_amount, erd.igst_amount, erd.total_amount
                FROM employee_reimbursement_details erd
                LEFT JOIN account_period ap ON ap.id = {0}
                WHERE erd.status = 'Approved' and erd.tax_status = 'Not Filed'
                )
            SELECT period, type, invoice_date, create_date, approved_date, description, customer_name, customer_gst_number, bill_number, cgst_amount, sgst_amount, igst_amount, total_amount 
            FROM tab 
            ORDER BY 5
        """.format(period_id)
        cr.execute(query)
        reimburse_export_data = cr.fetchall()

        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_dict = {'text_wrap': True, 'valign': 'vleft', 'border': 1}
        number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1}
        # merge_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'border': 1, 'bold': True}
        merge_number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1, 'bold': True}

        header_format = wbk.add_format(headers_style_dict_center)
        normal_style = wbk.add_format(normal_dict)
        number_style = wbk.add_format(number_dict)
        # merge_style = wbk.add_format(merge_dict)
        merge_number_style = wbk.add_format(merge_number_dict)

        number_style.num_format = '##,##,##,##,##,###0.00'
        merge_number_style.num_format = '##,##,##,##,##,###0.00'

        sheet1.set_column(0, 0, 25)
        sheet1.set_column(1, 1, 20)
        sheet1.set_column(2, 2, 20)
        sheet1.set_column(3, 3, 25)
        sheet1.set_column(4, 4, 20)
        sheet1.set_column(5, 6, 20)
        sheet1.set_column(7, 8, 20)
        # sheet1.set_column(7, 9 + len(payslip_components), 25)
        s3 = 0

        sheet1.write(s3, 0, "Month", header_format)
        sheet1.write(s3, 1, "Type", header_format)
        sheet1.write(s3, 2, "Invoice Date", header_format)
        sheet1.write(s3, 3, "Creation Date", header_format)
        sheet1.write(s3, 4, "Approved Date", header_format)
        sheet1.write(s3, 5, "Comments", header_format)
        sheet1.write(s3, 6, "Customer Name", header_format)
        sheet1.write(s3, 7, "GSTIN No", header_format)
        sheet1.write(s3, 8, "Invoice No", header_format)
        sheet1.write(s3, 9, "CGST", header_format)
        sheet1.write(s3, 10, "SGST", header_format)
        sheet1.write(s3, 11, "IGST", header_format)
        sheet1.write(s3, 12, "Total Turnover", header_format)

        s3 = 1

        for value in reimburse_export_data:
            invoice_date = self.env['employee.mail.correspondence'].custom_strftime('{S} %B %Y', value[2])
            create_date = self.env['employee.mail.correspondence'].custom_strftime('{S} %B %Y', value[3])
            approved_date = self.env['employee.mail.correspondence'].custom_strftime('{S} %B %Y', value[4]) if value[4] else ''
            clean = re.compile('<.*?>')
            invoice_date = re.sub(clean, '', invoice_date)
            create_date = re.sub(clean, '', create_date)
            approved_date = re.sub(clean, '', approved_date)
            sheet1.write(s3, 0, value[0], normal_style)
            sheet1.write(s3, 1, value[1], normal_style)
            sheet1.write(s3, 2, invoice_date, normal_style)
            sheet1.write(s3, 3, create_date, normal_style)
            sheet1.write(s3, 4, approved_date, normal_style)
            sheet1.write(s3, 5, value[5], normal_style)
            sheet1.write(s3, 6, value[6], normal_style)
            sheet1.write(s3, 7, value[7], normal_style)
            sheet1.write(s3, 8, value[8], normal_style)
            sheet1.write(s3, 9, self.env['employee.mail.correspondence'].format_money_value(float(value[9])), number_style)
            sheet1.write(s3, 10, self.env['employee.mail.correspondence'].format_money_value(float(value[10])), number_style)
            sheet1.write(s3, 11, self.env['employee.mail.correspondence'].format_money_value(float(value[11])), number_style)
            sheet1.write(s3, 12, self.env['employee.mail.correspondence'].format_money_value(float(value[12])), number_style)
            s3 += 1

        wbk.close()
        out = base64.encodestring(file_data.getvalue())
        return {'filecontent': out, 'filename': "Reimbursement Export Data.xlsx"}


class reimbursement_gst_items(models.Model):
    _name = 'reimbursement.gst.items'
    _description = 'Reimbursement GST Items'

    reimbursement_id = fields.Many2one("employee.reimbursement.details", "Reimbursement ID", ondelete='restrict', index=True)
    item_cgst_amount = fields.Float('CGST Amount', digits=(16, 4), default=0.0)
    item_sgst_amount = fields.Float('SGST Amount', digits=(16, 4), default=0.0)
    item_igst_amount = fields.Float('IGST Amount', digits=(16, 4), default=0.0)
    item_total_tax_amount = fields.Char('Total Tax Amount', compute='_item_total_tax_amount', store=False)
    item_total_amount = fields.Float('Total Amount', digits=(16, 4), default=0.0)
    item_description = fields.Char('Item Description')

    @api.depends('item_cgst_amount', 'item_sgst_amount', 'item_igst_amount')
    def _item_total_tax_amount(self):
        for gst_item in self:
            gst_item.item_total_tax_amount = gst_item.item_cgst_amount + gst_item.item_sgst_amount + gst_item.item_igst_amount

    @api.model
    def save_gst_item_details(self, id, data):
        for item in data:
            # logging.info(item)
            item['reimbursement_id'] = id
            if 'id' in item:
                item_id = item.pop('id')
                self.env['reimbursement.gst.items'].sudo().browse(int(item_id)).write(item)
            else:
                self.env['reimbursement.gst.items'].sudo().create(item)

    @api.model
    def delete_gst_item_details(self, ids):
        for id in ids:
            self.env['reimbursement.gst.items'].sudo().browse(int(id)).unlink()
        return True


class company_gst_details(models.Model):
    _name = 'company.gst.details'
    _description = 'Company GST Details'

    gst_api_info = fields.Text("GST API Info")
    gst_number = fields.Text("GST Number")

    @api.model
    def fetch_company_details(self, gst_number):
        cr = self._cr
        if gst_number:
            cr.execute("""SELECT CONCAT_WS(', ', NULLIF(REPLACE(addr->>'bnm', ',', ''), ''), NULLIF(REPLACE(addr->>'bno', ',', ''), ''), 
                NULLIF(REPLACE(addr->>'flno', ',', ''), ''), NULLIF(REPLACE(addr->>'st', ',', ''), ''), 
                NULLIF(REPLACE(addr->>'loc', ',', ''), ''), NULLIF(REPLACE(addr->>'dst', ',', ''), ''),
                NULLIF(REPLACE(addr->>'stcd', ',', ''), ''), 
                NULLIF(REPLACE(addr->>'pncd', ',', ''), '')) as addr, tradeNam as tradename, 
                CONCAT_WS(', ', NULLIF(REPLACE(addr->>'bnm', ',', ''), ''), NULLIF(REPLACE(addr->>'bno', ',', ''), ''), 
                NULLIF(REPLACE(addr->>'flno', ',', ''), ''), NULLIF(REPLACE(addr->>'st', ',', ''), '')) as strt1,
                CONCAT_WS(', ', NULLIF(REPLACE(addr->>'loc', ',', ''), ''), NULLIF(REPLACE(addr->>'dst', ',', ''), '')) as strt2,
                NULLIF(REPLACE(addr->>'pncd', ',', ''), '') zipcode
                FROM (SELECT COALESCE(gst_api_info::json->'taxpayerInfo', gst_api_info::json->'data')->'pradr'->'addr' as addr, 
                COALESCE(gst_api_info::json->'taxpayerInfo',gst_api_info::json->'data')->>'tradeNam' as tradeNam
                FROM company_gst_details
                WHERE gst_number = '{0}') as final;
                """.format(gst_number))
            gst_details = cr.dictfetchone()
            if gst_details:
                return {'data_found': True, 'company_name': gst_details['tradename'], 'address': gst_details['addr'], 'street1': gst_details['strt1'], 'street2': gst_details['strt2'], 'zipcode': gst_details['zipcode']}
            else:
                key = self.env["ir.config_parameter"].sudo().get_param('appyflow_key', False,)
                if key:
                    response = requests.get("https://appyflow.in/api/verifyGST?gstNo=" + gst_number + "&key_secret="+key)
                    if response.status_code == 200:
                        self.env['company.gst.details'].create({'gst_api_info': response.text, 'gst_number': gst_number})
                        cr.commit()
                        cr.execute("""SELECT CONCAT_WS(', ', NULLIF(REPLACE(addr->>'bnm', ',', ''), ''), NULLIF(REPLACE(addr->>'bno', ',', ''), ''), 
                                        NULLIF(REPLACE(addr->>'flno', ',', ''), ''), NULLIF(REPLACE(addr->>'st', ',', ''), ''), 
                                        NULLIF(REPLACE(addr->>'loc', ',', ''), ''), NULLIF(REPLACE(addr->>'stcd', ',', ''), ''), 
                                        NULLIF(REPLACE(addr->>'pncd', ',', ''), '')) as addr, tradeNam as tradename, 
                                        CONCAT_WS(', ', NULLIF(REPLACE(addr->>'bnm', ',', ''), ''), NULLIF(REPLACE(addr->>'bno', ',', ''), ''), 
                                        NULLIF(REPLACE(addr->>'flno', ',', ''), ''), NULLIF(REPLACE(addr->>'st', ',', ''), '')) as strt1,
                                        CONCAT_WS(', ', NULLIF(REPLACE(addr->>'loc', ',', ''), ''), NULLIF(REPLACE(addr->>'dst', ',', ''), '')) as strt2,
                                        NULLIF(REPLACE(addr->>'pncd', ',', ''), '') zipcode
                                        FROM (SELECT COALESCE(gst_api_info::json->'taxpayerInfo',gst_api_info::json->'data')->'pradr'->'addr' as addr, 
                                        COALESCE(gst_api_info::json->'taxpayerInfo',gst_api_info::json->'data')->>'tradeNam' as tradeNam FROM company_gst_details
                                        WHERE gst_number = '{0}') as final;
                                        """.format(gst_number))
                        gst_details = cr.dictfetchone()
                        if gst_details:
                            return {'data_found': True, 'company_name': gst_details['tradename'], 'address': gst_details['addr'], 'street1': gst_details['strt1'], 'street2': gst_details['strt2'], 'zipcode': gst_details['zipcode']}
        return {'data_found': False}
