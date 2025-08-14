# -*- coding: utf-8 -*-
import odoo
from odoo import osv, SUPERUSER_ID
from odoo import api, fields, models, _, tools
import logging
import datetime
import calendar
from dateutil.relativedelta import relativedelta
from odoo.osv import expression
from .config import WebBaseURL, EmailConfig
import re
from collections import defaultdict
import base64
from itertools import zip_longest
import json
from odoo.addons.base.models.res_lang import intersperse
import traceback
from datetime import date
from ast import literal_eval
from odoo.tools.image import image_data_uri
from odoo.tools import sql
from odoo.http import request
from odoo.exceptions import ValidationError, UserError, AccessError
import threading
import requests
from io import BytesIO
import xlsxwriter

# from num2words import num2words

DEFAULT_DATE_FORMAT = '%m/%d/%Y'
AUDIT_ACTION = [('View', 'View'), ('Edit', 'Edit')]
_logger = logging.getLogger(__name__)
TYPE_TAX_USE = [('sales', 'Sales'), ('purchases', 'Purchases'), ('all', 'All')]
TAX_COMPUTATION_TYPE = [('fixed', 'Fixed'), ('percent', 'Percentage of Price')]
API_TYPE = [('SOAP', 'SOAP'), ('REST', 'REST')]
PUNCH_STATE = [('0','Punch In'),('1','Punch Out')]

class MailThreadInherited(models.AbstractModel):
    _inherit = 'mail.thread'

    @api.model
    def _routing_handle_bounce(self, email_message, message_dict):
        """ Handle bounce of incoming email. Based on values of the bounce (email
        and related partner, send message and its messageID)

          * find blacklist-enabled records with email_normalized = bounced email
            and call ``_message_receive_bounce`` on each of them to propagate
            bounce information through various records linked to same email;
          * if not already done (i.e. if original record is not blacklist enabled
            like a bounce on an applicant), find record linked to bounced message
            and call ``_message_receive_bounce``;

        :param email_message: incoming email;
        :type email_message: email.message;
        :param message_dict: dictionary holding already-parsed values and in
            which bounce-related values will be added;
        :type message_dict: dictionary;
        """
        bounced_record, bounced_record_done = False, False
        bounced_email, bounced_partner = message_dict['bounced_email'], message_dict['bounced_partner']
        bounced_msg_id, bounced_message = message_dict['bounced_msg_id'], message_dict['bounced_message']

        if bounced_email:
            bounced_model, bounced_res_id = bounced_message.model, bounced_message.res_id

            if bounced_model and bounced_model in self.env and bounced_res_id:
                bounced_record = self.env[bounced_model].sudo().browse(bounced_res_id).exists()

            bl_models = self.env['ir.model'].sudo().search(['&', ('is_mail_blacklist', '=', True), ('model', '!=', 'mail.thread.blacklist')])
            for model in [bl_model for bl_model in bl_models if bl_model.model in self.env]:  # transient test mode
                rec_bounce_w_email = self.env[model.model].sudo().search([('email_normalized', '=', bounced_email)])
                rec_bounce_w_email._message_receive_bounce(bounced_email, bounced_partner)
                bounced_record_done = bounced_record_done or (bounced_record and model.model == bounced_model and bounced_record in rec_bounce_w_email)

            # set record as bounced unless already done due to blacklist mixin
            if bounced_record and not bounced_record_done and issubclass(type(bounced_record), self.pool['mail.thread']):
                bounced_record._message_receive_bounce(bounced_email, bounced_partner)

            if bounced_partner and bounced_message:
                self.env['mail.notification'].sudo().search([('mail_message_id', '=', bounced_message.id), ('res_partner_id', 'in', bounced_partner.ids)]).write({'notification_status': 'bounce'})
        if bounced_record or bounced_email:
            try:
                msg = message_dict
                cr = self._cr
                admin_email_list = []
                cr.execute(""" SELECT res.id
                FROM res_users res
                JOIN res_partner pt on pt.id = res.partner_id
                JOIN res_groups_users_rel rel on res.id = rel.uid
                JOIN res_groups grp on grp.id = rel.gid
                JOIN ir_module_category cat on cat.id = grp.category_id
                WHERE cat.name = 'HRMS' and grp.name in ('Administrator')
                ORDER BY res.id asc""")
                admin_logins = cr.dictfetchall()
                if admin_logins:
                    for admin_login in admin_logins:
                        admin_email_list.append(admin_login['id'])
                for admin_email in admin_email_list:
                    userObj = self.env['res.users'].sudo().browse(admin_email)
                    if userObj:
                        notificationVals = {'active': True, 'short_description': msg.get('subject', ''), 'user_id': userObj.id, 'notification_type': 'email_bounce'}
                        notificationObj = self.env['user.notifications'].create(notificationVals)
                        self.env['notification.mail.correspondence'].create({'user_notification_id': notificationObj.id, 'mail_sender': msg.get('from', ''), 'mail_subject': msg.get('subject', ''), 'mail_body': msg.get('body', ''), 'mail_to': msg.get('to', ''), 'mail_cc': msg.get('cc', ''), })
            except Exception as e:
                logging.info(e)
                logging.info(traceback.format_exc())
                logging.info("Error in reading bounce email")
        if bounced_record:
            _logger.info('Routing mail from %s to %s with Message-Id %s: not routing bounce email from %s replying to %s (model %s ID %s)', message_dict['email_from'], message_dict['to'], message_dict['message_id'], bounced_email, bounced_msg_id, bounced_model, bounced_res_id)
        elif bounced_email:
            _logger.info('Routing mail from %s to %s with Message-Id %s: not routing bounce email from %s replying to %s (no document found)', message_dict['email_from'], message_dict['to'], message_dict['message_id'], bounced_email, bounced_msg_id)
        else:
            _logger.info('Routing mail from %s to %s with Message-Id %s: not routing bounce email.', message_dict['email_from'], message_dict['to'], message_dict['message_id'])


class MailMail(models.Model):
    _inherit = 'mail.mail'

    @api.model
    def process_email_queue(self, ids=None):
        """Inherited to make limit value as dynamic"""
        cr = self._cr
        filters = ['&', ('state', '=', 'outgoing'), '|', ('scheduled_date', '<', datetime.datetime.now()), ('scheduled_date', '=', False)]
        if 'filters' in self._context:
            filters.extend(self._context['filters'])
        # TODO: make limit configurable
        cr.execute("""SELECT key, value FROM ir_config_parameter WHERE key = 'mail.process.queue.limit' """)
        limit = cr.dictfetchone()
        limit = int(limit['value']) if limit else 20
        filtered_ids = self.search(filters, limit=limit).ids
        if not ids:
            ids = filtered_ids
        else:
            ids = list(set(filtered_ids) & set(ids))
        ids.sort()
        res = None
        try:
            # auto-commit except in testing mode
            auto_commit = not getattr(threading.currentThread(), 'testing', False)
            res = self.browse(ids).send(auto_commit=auto_commit)
        except Exception:
            _logger.exception("Failed processing mail queue")
        return res


class event_details(models.Model):
    _name = 'event.details'
    _inherit = ['image.mixin']
    _description = "Event Details Contains images of related events"
    _order = 'create_date asc'

    event_image = fields.Image(string='Image', max_width=1024, max_height=1024, required=True)
    # event_image_name =  fields.Char(string = 'Image Name')
    # event_image_web = fields.Binary(compute='_compute_event_image_web', store=True, attachment=False)
    is_active = fields.Boolean("Active", default=True)
    event_header_id = fields.Many2one("event.header", string="Event Header ID", required=True)

    # @api.depends('event_image')
    # def _compute_event_image_web(self):
    #     for event in self:
    #         event.event_image_web = tools.image_process(event.event_image, size=(180, 0))

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(event_details, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            for res in result:
                if 'event_image_web' in res and res['event_image_web']:
                    res['event_image_web'] = res['event_image_web'].decode()
            return result

    def create(self, vals):
        if 'event_image' in vals and vals['event_image']:
            self.image_1920 = vals['event_image']
        res = super(event_details, self).create(vals)
        return res

    def write(self, vals):
        if 'event_image' in vals and vals['event_image']:
            self.image_1920 = vals['event_image']
        res = super(event_details, self).write(vals)
        return res

    @api.model
    def get_event_gallery_data(self, data):
        if 'header_id' in data and data['header_id']:
            result = self.env['event.details'].search_read([('event_header_id', '=', data['header_id'])], limit=3, fields=['id', 'image_1024'])
            return result
        return False


class event_header(models.Model):
    _name = 'event.header'
    _description = "Event Header"
    _order = 'sequence asc'

    event_detail_ids = fields.One2many("event.details", "event_header_id", string="Event Details", required=True)
    name = fields.Char("Event Name", required=True)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    date = fields.Date(string='Event Date', required=True)
    location = fields.Char("Location")
    description = fields.Text("Description")
    is_active = fields.Boolean("Active", default=True)
    is_template = fields.Boolean("Use it as template", default=False)
    sequence = fields.Integer("Sequence", default=0)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(event_header, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class company_announcement_messages(models.Model):
    _name = 'company.announcement.messages'
    _description = "Company Announcements and Messages"

    name = fields.Char("Title", required=True)
    description = fields.Text("Description", required=True)
    hash_tags = fields.Char("Hash Tags")
    active = fields.Boolean("Active", default=True)
    sequence = fields.Integer("Sequence", default=0)
    is_template = fields.Boolean("Use it as template", default=False)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(company_announcement_messages, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class holiday_list_details(models.Model):
    _name = 'holiday.list.details'
    _description = "Holiday Details contains list of holidays in a year"
    _order = 'date asc'

    date = fields.Date(string='Date')
    description = fields.Text("Holiday Description")
    active = fields.Boolean("Active", default=True)
    holiday_header_id = fields.Many2one("holiday.list.header", string="Holiday Header ID", required=True)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(holiday_list_details, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class holiday_list_header(models.Model):
    _name = 'holiday.list.header'
    _description = "Holiday Header"

    holiday_list_ids = fields.One2many("holiday.list.details", "holiday_header_id", string="Holiday Details", required=True)
    name = fields.Char("Name", required=True)
    start_date = fields.Date(string='Start Date', required=True)
    end_date = fields.Date(string='End Date', required=True)
    location = fields.Char("Location", required=True)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    description = fields.Text("Description")
    active = fields.Boolean("Active", default=True)
    is_template = fields.Boolean("Use it as template", default=False)

    @api.model
    def get_company_holiday_list(self, data):
        uid = self.env.uid
        today_date = date.today()
        queryCondition = ""
        if not data: data = {}
        holiday_header_name = None
        employee_work_location = self.env['employee.profile'].sudo().search_read([('user_id', '=', uid)], fields=['work_location'])
        employee_work_location = employee_work_location[0] if employee_work_location else []
        # default_holiday_header_id = self.env['holiday.list.header'].sudo().search_read([('name','=','Holiday List '+str(today_date.year)+' - Bangalore')],fields=['name'],limit=1)
        query = """
            SELECT to_char(det.date,'DD/MM/YYYY') as date,to_char(det.date,'Day') as day,det.description  
            FROM holiday_list_details det
            JOIN holiday_list_header head ON head.id = det.holiday_header_id
            WHERE 1=1 AND head.active = true
        """
        if 'search' in data:
            search_dict = data['search']
            if re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) >= 1:
                queryCondition = ''
                filter_dict = literal_eval(search_dict)
                if 'name' in filter_dict and filter_dict['name']:
                    queryCondition += ''' and head.name:: text ilike '%s' ''' % ('%' + filter_dict['name'] + '%')
                if 'header_id' in filter_dict and filter_dict['header_id']:
                    queryCondition += ''' and head.id = '%s' ''' % (filter_dict['header_id'])
        else:
            holiday_header_name = "Holiday List " + str(today_date.year) + " - "
            if 'work_location' in employee_work_location and employee_work_location['work_location']:
                holiday_header_name += employee_work_location['work_location']
                queryCondition += ''' AND head.start_date = '%s' AND head.end_date = '%s' AND head.location = '%s' and head.name = '%s' ''' % (date(today_date.year, 1, 1), date(today_date.today().year, 12, 31), employee_work_location['work_location'], holiday_header_name)
            else:
                holiday_header_name += 'Bangalore'
                queryCondition += ''' AND head.start_date = '%s' AND head.end_date = '%s' and head.name = '%s' ''' % (date(today_date.year, 1, 1), date(today_date.today().year, 12, 31), holiday_header_name)

        if data['length'] == -1:
            queryOrder = ''' ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        data = self.env['employee.profile'].execute_tree_view(query, queryCondition, queryOrder)
        data['holiday_header_name'] = holiday_header_name if holiday_header_name else ''
        return data

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(holiday_list_header, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class employee_type(models.Model):
    _name = 'employee.type'
    _description = "Employee Type Either External or Internal"

    name = fields.Char("Employee Type", required=True)
    description = fields.Text("Employee Type Description")
    active = fields.Boolean("Active", default=True)
    sequence = fields.Integer("Sequence", default=0)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(employee_type, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class res_nationality(models.Model):
    _name = 'res.nationality'
    _description = "Nationality"
    _order = 'name asc'
    _rec_name = 'name'

    name = fields.Char("Name", required=True)
    active = fields.Boolean("Active", default=True)

    @api.model
    def search_nationality_terms(self, terms):
        cr = self.env.cr
        result = []
        cr.execute("""SELECT DISTINCT name as label, id as value
            FROM res_nationality 
            WHERE name ilike '%{0}%' 
            LIMIT 5""".format(terms))
        data = cr.dictfetchall()
        if data:
            return data
        return result

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(res_nationality, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class employee_mail_correspondence(models.Model):
    _name = 'employee.mail.correspondence'
    _description = "Employee Mail Correspondence"

    employee_id = fields.Many2one('employee.profile', 'Employee ID', required=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    mail_sender = fields.Char(string='Sender', required=True)
    mail_subject = fields.Char(string='Subject')
    mail_body = fields.Text(string='Body')
    mail_to = fields.Char(string='To', required=True)
    mail_cc = fields.Char(string='Cc')
    mail_date_sent = fields.Datetime(string='Date Sent', required=True)
    state = fields.Selection([('outgoing', 'Outgoing'), ('incoming', 'Incoming')], "State", default="outgoing")
    attachments = fields.One2many('employee.mail.correspondence.attachment', 'correspondence_id', string='Attachments')

    # show_in_report = fields.Boolean('Show in Report', default = False)

    @api.model
    def get_template_details(self, employee_id, record_type):
        cr = self.env.cr
        search_filter = []
        cr.execute("""SELECT key, value FROM ir_config_parameter WHERE key = 'email.attachment.count.limit' """)
        email_attachment_file_count_limit = cr.fetchone()
        email_attachment_file_count_limit = email_attachment_file_count_limit[1] if email_attachment_file_count_limit else 1
        if record_type == 'education':
            search_filter.append(('code', '=', 'Education Verification'))
        if record_type == 'experience':
            search_filter.append(('code', '=', 'Employment Verification'))
        if record_type == 'termination':
            search_filter.append(('code', '=', 'Termination Letter'))
        if search_filter and len(search_filter) > 0:
            template_category = self.env['email.template.category'].search([('active', '=', True), search_filter[0]])
        else:
            template_category = self.env['email.template.category'].search([('active', '=', True)])
        # sender_details = self.get_admin_email()
        # admin_employer_details = EmailConfig.getAdminEmployerMailIds(self, employee_id)
        return {'email_to': '', 'email_templates_category': [{'id': category.id, 'name': category.code} for category in template_category], 'email_attachment_file_count_limit': email_attachment_file_count_limit}

    @api.model
    def get_template_data(self, category_id):
        template_obj = self.env['email.template'].search([('active', '=', True), ('category_id', '=', int(category_id))])
        return [{'id': template.id, 'text': template.name} for template in template_obj]

    @api.model
    def load_template_data(self, template_id, employee_id, data):
        employee_id = int(employee_id) if employee_id else False
        dataObj = {}
        # employeeObj = self.env['employee.profile'].search_read([('id','=',employee_id)])
        # employeeObj = employeeObj[0]
        employeeObj = self.env['employee.profile'].search([('id', '=', int(employee_id))])
        # employmentObj = False
        # educationObj = False
        # if data['recordType'] == 'experience':
        #     employmentObj = self.env['employee.employment.details'].search_read([('id','=',int(data['employment_id']))], ['ex_employee_id','id', 'employee_id', 'job_title', 'organisation_name', 'years_of_experience', 'industry', 'start_date', 'end_date', 'contact_name', 'contact_number', 'contact_email', 'salary', 'employee_number', 'employment_status', 'contract_contact_name', 'contract_contact_number', 'contract_contact_email', 'reason_leaving', 'street', 'street2', 'zip', 'city', 'state_id', 'country_id','offer_letter_file_name', 'offer_letter_file_size', 'service_letter_file_name', 'service_letter_file_size', 'verified_by', 'verification_status', 'verified_task_id', 'supervisor_name', 'supervisor_email', 'supervisor_contact_number', 'hr_name', 'hr_email', 'hr_contact_number','payslip_ids'])
        #     employmentObj = employmentObj[0] if employmentObj else employmentObj
        # if data['recordType'] == 'education':
        #     educationObj = self.env['employee.education.details'].search_read([('id','=',int(data['education_id']))],['is_qualified','marksheet_document_file_name', 'marksheet_document_file_size', 'degree_document_file_name', 'degree_document_file_size', 'provisional_document_file_name', 'provisional_document_file_size', 'id', 'employee_id', 'institute_name', 'major', 'degree', 'graduated_date', 'name_of_level', 'is_school', 'address', 'email', 'phone_number', 'from_date', 'to_date', 'registration_number', 'course_attended', 'marks_obtained', 'discipline',  'street', 'street2', 'zip', 'city', 'state_id', 'country_id', 'verified_by', 'verification_status', 'verified_task_id','university_name','education_type','year_of_passing'])
        #     educationObj = educationObj[0] if educationObj else educationObj
        dataObj.update({'empObj': employeeObj})
        result = {}
        email_template_obj = self.env.get('email.template')
        template_rec = email_template_obj.browse(int(template_id))
        if int(template_id) == 0:
            raise osv.except_osv(_('Warning!'), _('Please Select Template.'))
        email_name = template_rec.name
        email_body = self.getEmailDataParsed(template_rec.email_body or '', dataObj, email_name)
        email_subject = self.getEmailDataParsed(template_rec.email_subject or '', dataObj, email_name)
        result.update({'email_body': email_body, 'email_name': email_name, 'email_subject': email_subject})
        return result

    # attachmentList is list of dict with dict keys - data and file_name
    def send_automated_email(self, email_subject, email_body, email_to, email_cc='', emplObj=None, trackAudit=False, attachmentList=[]):
        cr = self.env.cr
        emailObj = False
        corr_vals = {}
        correspondence_attachment = []
        current_date = datetime.datetime.utcnow()
        if emplObj:
            emplId = emplObj.id
            company_id = emplObj.company_id.id
            mail_server_result = EmailConfig.get_server_config(self, cr)
            custom_email_address = EmailConfig.get_server_email_address(self, cr)
            if mail_server_result:
                mail_server = mail_server_result[0]
                sender_name = mail_server_result[1]
                try:
                    mail_obj = self.env['mail.mail']
                    values = {'state': 'outgoing', 'auto_delete': 'TRUE', 'subject': email_subject, 'body_html': email_body, 'email_to': email_to, 'email_cc': email_cc, 'email_from': tools.formataddr((custom_email_address, sender_name or u"False")), 'mail_server_id': mail_server, }
                    emailObj = mail_obj.sudo().create(values)
                    if emailObj and attachmentList:
                        attachment_ids = []
                        ir_attachment = self.env['ir.attachment']
                        for file_data in attachmentList:
                            if file_data['data']:
                                attachment_data = {'name': file_data['file_name'], 'datas': file_data['data'], 'res_model': 'mail.message', 'res_id': emailObj.mail_message_id.id, }
                                correspondence_attachment.append({'name': file_data['file_name'], 'attachment_file': file_data['data']})
                                attachment_ids.append(ir_attachment.create(attachment_data).id)
                        if attachment_ids:
                            emailObj.write({'attachment_ids': [(6, 0, attachment_ids)]})
                    if trackAudit:
                        corr_vals.update({'employee_id': emplId, 'mail_sender': tools.formataddr((custom_email_address, sender_name or u"False")), 'mail_to': email_to, 'mail_cc': email_cc, 'mail_subject': email_subject, 'mail_body': email_body, 'mail_date_sent': current_date, 'company_id': company_id, 'state': 'outgoing', })
                        curr_id = self.env['employee.mail.correspondence'].sudo().create(corr_vals)
                        correspondence_attachment_ids = []
                        if correspondence_attachment:
                            for c_attachment in correspondence_attachment:
                                c_id = self.env['employee.mail.correspondence.attachment'].sudo().create(c_attachment).id
                                correspondence_attachment_ids.append(c_id)
                            curr_id.sudo().write({"attachments": [(6, 0, correspondence_attachment_ids)]})
                except Exception as e:
                    logging.info(e)
                    logging.info(traceback.format_exc())
                    logging.info("Unable to send email")
            else:
                logging.info("Mail Server not configured.")
        # logging.info("Inside Send Automated Email End = ", datetime.datetime.now())
        return emailObj

    def common_list_member(self, a, b):
        a_set = set(a)
        b_set = set(b)

        # check length
        if len(a_set.intersection(b_set)) > 0:
            return True
        else:
            return False

    @api.model
    def message_new(self, msg, custom_values=None):
        cr = self.env.cr
        self.env = api.Environment(cr, SUPERUSER_ID, {})
        vals = {}
        employeeId = ''
        if msg.get('subject', ''):
            subject = msg.get('subject', '')
            matched_strings = re.findall('\[(.*?)\]', subject)  # \[\[(.*?)\]\]
            if matched_strings:
                employeeId = matched_strings[0]
            else:
                matched_strings = re.findall('\{\(\[(.*?)\]\)\}', msg.get('body', ''))  # \[\[(.*?)\]\]
                if matched_strings:
                    employeeId = matched_strings[0]
            if not self.common_list_member(msg.get('cc', '').split(','), [tools.email_normalize(msg.get('from', ''))]) or msg.get('cc', '') == '':
                if employeeId:
                    empObj = self.env['employee.profile'].search([('employee_internal_id', '=', employeeId.strip())], limit=1)
                    if empObj:
                        empId = empObj.id
                        try:
                            if msg.get('attachments', False):
                                for attach in msg['attachments']:
                                    if 'cid' not in attach.info:
                                        # Excluding internal attachment
                                        file_name = attach.fname
                                        if file_name.split('.')[-1].strip('').lower() in ['jpg', 'jpeg', 'png', 'pdf']:
                                            self.env['employee.other.document.details'].create({'employee_id': empId, 'file_name': attach.fname, 'file': base64.b64encode(attach.content), 'file_description': 'From Incoming Email'})
                        except Exception as e:
                            logging.info('Error in Parsing Attachment from Incoming Email')
                            logging.info(traceback.format_exc())
                            logging.info(e)
                        # notificationObj = self.env['res.agents.tasks'].search([('employee_id','=',empId),('active','=', True)])
                        # if notificationObj and notificationObj.agent_user_id:
                        #     notificationVals = {'active':True, 'res_model': 'employee.profile', 'res_id': empId, 'short_description': empObj.first_name + ' '+ empObj.last_name, 'user_id': notificationObj.agent_user_id.id}
                        #     self.env['user.notifications'].create(notificationVals)
                        # attachments = msg.get('attachments', [])
                        vals.update({'employee_id': empId, 'mail_sender': msg.get('from', ''), 'mail_to': msg.get('to', ''), 'mail_cc': msg.get('cc', ''), 'mail_subject': msg.get('subject', ''), 'mail_body': msg.get('body', ''), 'mail_date_sent': msg.get('date', ''), 'state': 'incoming', })
                        return self.env['employee.mail.correspondence'].create(vals)  # super(employee_mail_correspondence, self).message_new(msg, dict(custom_values or {}, **vals))
                else:
                    return True
            else:
                return True

    @api.model
    def suffix(self, d):
        return '<sup>th</sup>' if 11 <= d <= 13 else {1: '<sup>st</sup>', 2: '<sup>nd</sup>', 3: '<sup>rd</sup>'}.get(d % 10, '<sup>th</sup>')

    @api.model
    def custom_strftime(self, format, t):
        if t:
            return t.strftime(format).replace('{S}', str(t.day) + self.suffix(t.day))
        else:
            return ''

    @api.model
    def getEmailDataParsed(self, emailContent, dataObj, email_template_name):
        cr = self.env.cr
        empObj = {}
        employee_pan_number = ''
        # employee_image_string = ''
        company_address = ''
        # candObj = {}
        if 'empObj' in dataObj and dataObj['empObj']:
            empObj = dataObj['empObj']
        if 'candObj' in dataObj and dataObj['candObj']:
            empObj = dataObj['candObj']  # self.env['candidate.profile'].search_read([('id','=',dataObj['candObj'])])  # empObj = empObj[0] if empObj else []
        # current_date = self.custom_strftime('{S} %B %Y', datetime.datetime.now().date)
        current_date = self.env['employee.profile'].convert_datetime_field(datetime.datetime.utcnow(), self.env.user)
        if current_date:
            current_date = current_date.split(' ')[0]
        else:
            current_date = ''
        # sender_details = self.get_admin_email()
        if 'permanent_account_number' in empObj and empObj['permanent_account_number']:
            employee_pan_number = empObj.permanent_account_number
        # PANObj = self.env['employee.identity.information'].search_read([('document_type','=','PAN'),('employee_id','=',empObj.id)])
        # if PANObj:
        #     PANObj = PANObj[0]
        #     employee_pan_number = PANObj['document_number']
        employee_full_name = ''
        if empObj and empObj['middle_name']:
            employee_full_name = (empObj['first_name'] or '') + ' ' + empObj['middle_name'] + ' ' + (empObj['last_name'] or '')
        elif empObj and empObj['first_name'] and empObj['last_name']:
            employee_full_name = (empObj['first_name'] or '') + ' ' + (empObj['last_name'] or '')
        login_url = WebBaseURL.get_login_base_url(self, cr)
        download_url = ''
        if empObj:
            download_url = login_url.strip('/') + '/download_employee_profile_report?id=' + str(empObj['id'])
        employee_doj = ''
        employee_relieving_date = ''
        employee_resigning_date = ''
        employee_terminated_date = ''
        if empObj and 'date_of_joining' in empObj and empObj['date_of_joining']:
            employee_doj = self.custom_strftime('{S} %B %Y', empObj['date_of_joining'])
        if empObj and 'relieving_date' in empObj and empObj['relieving_date']:
            employee_relieving_date = self.custom_strftime('{S} %B %Y', empObj['relieving_date'])
        if empObj and 'resigning_date' in empObj and empObj['resigning_date']:
            employee_resigning_date = self.custom_strftime('{S} %B %Y', empObj['resigning_date'])
        if empObj and 'terminated_date' in empObj and empObj['terminated_date']:
            employee_terminated_date = self.custom_strftime('{S} %B %Y', empObj['terminated_date'])
        emailContent = emailContent.replace('[[CURRENT_DATE]]', current_date)
        emailContent = emailContent.replace('[[UAN_NO]]', (empObj['universal_account_number'] or '&nbsp;') if empObj and 'universal_account_number' in empObj else '&nbsp;')
        emailContent = emailContent.replace('[[PF_NO]]', (empObj['pf_account_number'] or '&nbsp;') if empObj and 'pf_account_number' in empObj else '&nbsp;')
        emailContent = emailContent.replace('[[FIRSTNAME]]', (empObj['first_name'] or '') if empObj and empObj['first_name'] else '')
        emailContent = emailContent.replace('[[BLOODGROUP]]', (empObj['blood_group'] or '') if empObj and 'blood_group' in empObj and empObj['blood_group'] else '')
        emailContent = emailContent.replace('[[LASTNAME]]', (empObj['last_name'] or '') if empObj and 'last_name' in empObj and empObj['last_name'] else '')
        emailContent = emailContent.replace('[[MIDDLENAME]]', (empObj['middle_name'] or '') if empObj and 'middle_name' in empObj and empObj['middle_name'] else '')
        emailContent = emailContent.replace('[[JOINING_DATE]]', employee_doj)
        emailContent = emailContent.replace('[[RESIGNED_DATE]]', employee_resigning_date)
        emailContent = emailContent.replace('[[RELEIVING_DATE]]', employee_relieving_date)
        emailContent = emailContent.replace('[[SIGNATURE]]', self.get_user_signature(self.env.user.signature) if self.env.user.signature else self.env.user.partner_id.name or '')
        emailContent = emailContent.replace('[[APPLICANT_EMAIL]]', (empObj['email'] or '') if empObj and 'email' in empObj and empObj['email'] else '')
        emailContent = emailContent.replace('[[TERMINATED_DATE]]', employee_terminated_date or '')
        emailContent = emailContent.replace('[[TERMINATED_REASON]]', (empObj['terminated_reason'] or '') if empObj and 'terminated_reason' in empObj and empObj['terminated_reason'] else '')

        if empObj and 'employee_internal_id' in empObj and empObj['employee_internal_id']:
            emailContent = emailContent.replace('{([APPLICANT_ID])}', """<p style="display:none;" contenteditable="false">{([""" + (empObj['employee_internal_id'] or '') + """])}</p>""")
            emailContent = emailContent.replace('[[EMPLOYEE_ID]]', empObj['employee_internal_id'] or '')
        else:
            if empObj:
                emailContent = emailContent.replace('{([APPLICANT_ID])}', """<p style="display:none;" contenteditable="false">{([""" + (empObj['candidate_internal_id'] or '') + """])}</p>""")
                emailContent = emailContent.replace('[[EMPLOYEE_ID]]', empObj['candidate_internal_id'] or '')
        if employee_full_name:
            emailContent = emailContent.replace('[[EMPLOYEE_NAME]]', employee_full_name or '')

        company_logo = odoo.modules.get_module_resource('hr_xploria', 'static/src/img', ('xploria_official_logo.png'))
        with open(company_logo, "rb") as image_file:
            company_logo_string = base64.b64encode(image_file.read())
            company_logo_decoded = company_logo_string.decode("utf-8")
            emailContent = emailContent.replace('[[XPLORIA_LOGO]]', 'data:image/png;base64,' + company_logo_decoded)

        if empObj:
            if empObj.company_id:
                if empObj.company_id.company_logo:
                    company_logo_string = image_data_uri(empObj.company_id.company_logo)
                    emailContent = emailContent.replace('[[COMPANY_LOGO_SRC]]', company_logo_string)
                else:
                    emailContent = emailContent.replace('[[COMPANY_LOGO_SRC]]', '')
                emailContent = emailContent.replace('[[COMPANY_NAME]]', empObj.company_id.name)
                address_data = empObj.company_id.partner_id.sudo().address_get(adr_pref=['contact'])
                if address_data['contact']:
                    partner = empObj.company_id.partner_id.browse(address_data['contact']).sudo()
                    addrObj = empObj.company_id._get_company_address_update(partner)
                    company_address = addrObj['street'] + ' ' + addrObj['street2'] + ' ' + addrObj['city'] + '-' + addrObj['zip']
                    emailContent = emailContent.replace('[[COMPANY_ADDRESS]]', company_address)
                    emailContent = emailContent.replace('[[COMPANY_ADDRESS_CITY]]', addrObj['city'] or '')
                    emailContent = emailContent.replace('[[COMPANY_ADDRESS_STREET]]', addrObj['street'] or '')
                    emailContent = emailContent.replace('[[COMPANY_ADDRESS_STREET2]]', addrObj['street2'] or '')
                    emailContent = emailContent.replace('[[COMPANY_ADDRESS_ZIP]]', addrObj['zip'] or '')
                    emailContent = emailContent.replace('[[COMPANY_ADDRESS_COUNTRY]]', addrObj['country_id'].name or '')
                    emailContent = emailContent.replace('[[COMPANY_ADDRESS_STATE]]', addrObj['state_id'].name or '')
                emailContent = emailContent.replace('[[COMPANY_EMAIL]]', empObj.company_id.email or '')
                emailContent = emailContent.replace('[[COMPANY_MOBILE]]', empObj.company_id.phone or '')
                emailContent = emailContent.replace('[[COMPANY_WEBSITE]]', empObj.company_id.website or '')
                emailContent = emailContent.replace('[[COMPANY_HEADER_COLOR]]', empObj.company_id.report_header_color or '')
                if empObj.company_id.report_header_logo:
                    report_header_logo_string = image_data_uri(empObj.company_id.report_header_logo)
                    emailContent = emailContent.replace('[[COMPANY_HEADER_LOGO_SRC]]', report_header_logo_string)
                else:
                    emailContent = emailContent.replace('[[COMPANY_HEADER_LOGO_SRC]]', '')

            if 'image' in empObj and empObj.image:
                employee_image_string = image_data_uri(empObj.image)
                emailContent = emailContent.replace('[[EMP_IMG_SRC]]', employee_image_string or '')
            else:
                person_logo = odoo.modules.get_module_resource('web', 'static/src/img', ('user_placeholder.jpg'))
                with open(person_logo, "rb") as image_file:
                    person_logo_string = base64.b64encode(image_file.read())
                    employee_image_string = person_logo_string.decode("utf-8")
                    emailContent = emailContent.replace('[[EMP_IMG_SRC]]', employee_image_string or '')

        emailContent = emailContent.replace('[[APPLICATION_URL]]', login_url or '')
        if empObj:
            emailContent = emailContent.replace('[[COMPANY_NAME]]', empObj.company_id.name or '')

            emailContent = emailContent.replace('[[APPLICANT_NAME]]', employee_full_name or '')  # Profile Submission Placeholder
            cr.execute(""" SELECT contact_number
                FROM employee_family_details
                WHERE is_emergency_contact = true
                AND employee_id = {0}
                UNION ALL
                SELECT CONCAT_WS(' ',alternate_mobile_country_code,alternate_mobile) 
                FROM employee_profile WHERE id = {0}
                LIMIT 1 
                """.format(int(empObj['id'])))
            emergency_contact_number = cr.fetchone()
            emergency_contact_number = emergency_contact_number[0] if emergency_contact_number else ''
            emailContent = emailContent.replace('[[EMP_EMERGENCY_CONTACT]]', emergency_contact_number or '')
        docSignObj = self.env['employee.document.signature'].search([('active', '=', True), ('name', '=ilike', self.env.user.login)], order='create_date DESC', limit=1)
        if not docSignObj:
            docSignObj = self.env['employee.document.signature'].search([('active', '=', True)], order='create_date DESC', limit=1)
        if 'incrementObj' in dataObj and dataObj['incrementObj']:
            incrementObj = dataObj['incrementObj']
            emailContent = emailContent.replace('[[DOC_SIGNATURE]]', self.get_user_signature(incrementObj['document_signature']))
        else:
            if docSignObj:
                emailContent = emailContent.replace('[[DOC_SIGNATURE]]', self.get_user_signature(docSignObj.signature))
            else:
                emailContent = emailContent.replace('[[DOC_SIGNATURE]]', self.get_user_signature(self.env.user.signature) if self.env.user.signature else self.env.user.partner_id.name or '')

        if 'form16_obj' in dataObj and dataObj['form16_obj']:
            form16_obj = dataObj['form16_obj']
            emailContent = emailContent.replace('[[FISCAL_YEAR]]', form16_obj.fiscalyear_id.code or '')
        if 'candObj' in dataObj and dataObj['candObj']:
            candidateObj = dataObj['candObj']
            if candidateObj.intern_start_date:
                intern_start_date = self.custom_strftime('{S} %B %Y', candidateObj.intern_start_date)
                emailContent = emailContent.replace('[[INTERNSHIP_START_DATE]]', intern_start_date)
            else:
                emailContent = emailContent.replace('[[INTERNSHIP_START_DATE]]', '')
            if candidateObj.work_location:
                emailContent = emailContent.replace('[[CANDIDATE_WORK_LOCATION]]', candidateObj.work_location)
            else:
                emailContent = emailContent.replace('[[CANDIDATE_WORK_LOCATION]]', '')
            if candidateObj.intern_end_date:
                intern_end_date = self.custom_strftime('{S} %B %Y', candidateObj.intern_end_date)
                emailContent = emailContent.replace('[[INTERNSHIP_END_DATE]]', intern_end_date)
            else:
                emailContent = emailContent.replace('[[INTERNSHIP_END_DATE]]', '')
            if candidateObj.intern_start_date and candidateObj.intern_end_date:
                delta = relativedelta(candidateObj.intern_end_date, candidateObj.intern_start_date)
                month = delta.months if delta.months else 0
                days = delta.days if delta.days else 0
                years = delta.years if delta.years else 0
                if days >= 15:
                    month = month + 1
                if years:
                    month = month + (years * 12)
                emailContent = emailContent.replace('[[INTERNSHIP_DURATION]]', str(month) + ' month(s)')
            else:
                emailContent = emailContent.replace('[[INTERNSHIP_DURATION]]', '')
            if candidateObj and candidateObj.intern_location:
                emailContent = emailContent.replace('[[INTERNSHIP_LOCATION]]', candidateObj.intern_location or '')
            else:
                emailContent = emailContent.replace('[[INTERNSHIP_LOCATION]]', '')
            if candidateObj and candidateObj.internship_type:
                emailContent = emailContent.replace('[[INTERNSHIP_TYPE]]', candidateObj.internship_type or '')
            else:
                emailContent = emailContent.replace('[[INTERNSHIP_TYPE]]', '')
            if candidateObj and candidateObj.personal_email:
                emailContent = emailContent.replace('[[CANDIDATE_EMAIL]]', candidateObj.personal_email or '')
            else:
                emailContent = emailContent.replace('[[CANDIDATE_EMAIL]]', '')
            if candidateObj and candidateObj.designation:
                emailContent = emailContent.replace('[[CANDIDATE_DESIGNATION]]', candidateObj.designation or '')
            else:
                emailContent = emailContent.replace('[[CANDIDATE_DESIGNATION]]', '')
            if candidateObj and candidateObj.designation:
                emailContent = emailContent.replace('[[EMPLOYEE_DESIGNATION]]', candidateObj.designation or '')
            else:
                emailContent = emailContent.replace('[[EMPLOYEE_DESIGNATION]]', '')
            candidate_address = ''
            if candidateObj and candidateObj.city:
                candidate_address = candidateObj.city
            if candidateObj and candidateObj.state_id:
                candidate_address = candidate_address + ', ' + candidateObj.state_id.name
            emailContent = emailContent.replace('[[CANDIDATE_ADDRESS]]', candidate_address)
        if 'incrementObj' in dataObj and dataObj['incrementObj']:
            incrementObj = dataObj['incrementObj']
            emailContent = emailContent.replace('[[EMPLOYEE_DESIGNATION]]', incrementObj['employee_designation'] or '')
        emailContent = emailContent.replace('[[EMPLOYEE_DESIGNATION]]', (empObj['designation'] or '') if empObj and 'designation' in empObj and empObj['designation'] else '')
        if 'assetsObj' in dataObj and dataObj['assetsObj']:
            # date_tag = """ <th style="border:1px solid #000;padding-left:5px;padding-right:5px;background-color:#70AD47;">Allocated Date</th>"""
            # if email_template_name == 'Asset De-Allocation Email':
            #     date_tag = """ <th style="border:1px solid #000;padding-left:5px;padding-right:5px;background-color:#70AD47;">De-Allocated Date</th>"""
            asset_table_tag = """<table style="width:100%;border-collapse: collapse;margin-top:0in;margin-right:0in;margin-bottom:.55pt;">
                <thead>
                    <th style="border:1px solid #000;padding-left:5px;padding-right:5px;background-color:#70AD47;">Equipment Name</th>
                    <th style="border:1px solid #000;padding-left:5px;padding-right:5px;background-color:#70AD47;">Category</th>
                    <th style="border:1px solid #000;padding-left:5px;padding-right:5px;background-color:#70AD47;">Publisher</th>
                    <th style="border:1px solid #000;padding-left:5px;padding-right:5px;background-color:#70AD47;">Model</th>
                    <th style="border:1px solid #000;padding-left:5px;padding-right:5px;background-color:#70AD47;">Serial Number/Asset ID</th>
              </thead> 
              <tbody>"""
            asset_row_string = ''
            for assetObj in dataObj['assetsObj']:
                # allocated_date = None
                # for asset_data_id in assetObj.employee_equipment_ids:
                #     if email_template_name == 'Asset De-Allocation Email':
                #         logging.info("assetObj.employee_equipment_ids")
                #         logging.info(assetObj.employee_equipment_ids)
                #     else:
                #         if asset_data_id.is_active == True:
                #             allocated_date = asset_data_id.allocate_date
                asset_row_string += """<tr style="line-height:20px;">
                            <td style="border:1px solid #000;padding-left:5px;padding-right:5px;">
                                    """ + str(assetObj.name) + """
                            </td><td style="border:1px solid #000;padding-left:5px;padding-right:5px;">
                                    """ + str(assetObj.category_id.name) + """
                            </td><td style="border:1px solid #000;padding-left:5px;padding-right:5px;">
                                    """ + str(assetObj.publisher_id.name) + """
                            </td><td style="border:1px solid #000;padding-left:5px;padding-right:5px;">
                                    """ + str(assetObj.model) + """
                            </td><td style="border:1px solid #000;padding-left:5px;padding-right:5px;">
                                    """ + str(assetObj.serial_no) + """
                            </td></tr>"""
            asset_table_tag += asset_row_string + """</tbody> </table> """
            emailContent = emailContent.replace('[[ALLOCATED_ASSET_DETAILS]]', asset_table_tag)

        if 'incrementObj' in dataObj and dataObj['incrementObj']:
            incrementObj = dataObj['incrementObj']
            increment_effective_date = ''
            # dd/mm/yyyy
            if incrementObj and 'effective_date' in incrementObj and incrementObj['effective_date']:
                increment_effective_date = self.custom_strftime('{S} %B %Y', incrementObj['effective_date'])
            increment_approved_date = ''
            if incrementObj and 'approved_date' in incrementObj and incrementObj['approved_date']:
                increment_approved_date = self.custom_strftime('%d/%m/%Y', incrementObj['approved_date'])
            if not increment_approved_date:
                increment_approved_date = self.custom_strftime('%d/%m/%Y', incrementObj['create_date'])
            emailContent = emailContent.replace('[[INCREMENT_EFFECTIVE_DATE]]', increment_effective_date or '')
            empWorkLocation = incrementObj.employee_location or empObj.work_location
            emailContent = emailContent.replace('[[WORK_LOCATION]]', empWorkLocation or '')
            emailContent = emailContent.replace('[[INCREMENT_YEAR]]', incrementObj.fiscalyear_id.code or '')
            emailContent = emailContent.replace('[[INCREMENT_APPROVED_DATE]]', increment_approved_date or '')
            cr.execute(""" SELECT TO_CHAR(TO_DATE(code, 'MM/YYYY'), 'MonthYYYY')
                FROM account_period
                WHERE fiscal_year_id = {0}
                ORDER BY id DESC
                LIMIT 1;""".format(incrementObj.fiscalyear_id.id))
            last_fiscal_year_month = cr.fetchone()
            last_fiscal_year_month = last_fiscal_year_month[0] if last_fiscal_year_month else ''
            emailContent = emailContent.replace('[[FISCAL_LAST_MONTH]]', last_fiscal_year_month or '')
            if incrementObj.notice:
                try:
                    notice_data = json.loads(incrementObj.notice.replace("'", '"'))
                    li_tag = ''
                    for n_data in notice_data:
                        li_tag += "<li>" + n_data['value'] + "</li>"
                    if li_tag:
                        notes_tag = """<ul class="employee_salary_structure_notes">
                                     """ + li_tag + """
                                 </ul>"""
                        emailContent = emailContent.replace('[[INCREMENT_OBJ_NOTICE]]', notes_tag)
                    else:
                        emailContent = emailContent.replace('[[INCREMENT_OBJ_NOTICE]]', '')
                except:
                    notice_data = incrementObj.notice
                    emailContent = emailContent.replace('[[INCREMENT_OBJ_NOTICE]]', notice_data)
            else:
                emailContent = emailContent.replace('[[INCREMENT_OBJ_NOTICE]]', '')
            if incrementObj.increment_component_data:
                increment_component_data = json.loads(incrementObj.increment_component_data.replace("'", '"'))
                table_tag = """<table style="width:100%;border-collapse: collapse;margin-top:0in;margin-right:0in;margin-bottom:.55pt;">
                        <thead>
                            <th style="border:1px solid #000;padding-left:5px;padding-right:5px;background-color:#70AD47;">Salary Components</th>
                            <th style="border:1px solid #000;padding-left:5px;padding-right:5px;background-color:#70AD47;">Per Month (In Rs.)</th>
                            <th style="border:1px solid #000;padding-left:5px;padding-right:5px;background-color:#70AD47;">Per Annum (In Rs.)</th>
                      </thead> 
                      <tbody>"""
                row_string = ''
                month_total = 0
                year_total = 0
                increment_component_data = sorted(increment_component_data, key=lambda i: i['payslip_component'][2])
                for data in increment_component_data:
                    if data['amount']:
                        payslipCompObj = self.env['increment.letter.components'].browse(int(data['payslip_component'][0]))
                        row_string += """<tr style="line-height:20px;">
                            <td style="border:1px solid #000;padding-left:5px;padding-right:5px;">
                                    """ + str(payslipCompObj.display_name) + """
                            </td>"""
                        if data['type_of_salary_credited'] == 'Monthly':
                            month_total += float(data['amount'])
                            year_total += float(data['amount']) * 12
                            row_string += """
                            <td style="border:1px solid #000;padding-left:5px;padding-right:5px;">
                                <label style="float:right;">
                                """ + self.format_money_value(float(data['amount'])) + """
                                </label>
                            </td>
                            <td style="border:1px solid #000;padding-left:5px;padding-right:5px;">
                                <label style="float:right;">
                                """ + self.format_money_value(float(data['amount']) * 12) + """
                                </label>
                            </td>"""
                        else:
                            if data['type_of_salary_credited'] == 'Monthly':
                                year_amount = float(data['amount']) * 12
                            else:
                                year_amount = float(data['amount'])
                            year_total += float(year_amount)
                            row_string += """
                            <td style="border:1px solid #000;padding-left:5px;padding-right:5px;">&nbsp;</td>
                            <td style="border:1px solid #000;padding-left:5px;padding-right:5px;text-align:right;">
                                <label id="employee_salary_amount">
                                    """ + self.format_money_value(year_amount) + """
                                </label>
                            </td>"""

                table_tag += row_string + """ <tr style="line-height:20px;">
                                <td style="border:1px solid #000;padding-left:5px;padding-right:5px;font-weight: bold;">Net Salary</td>
                                <td style="border:1px solid #000;padding-left:5px;padding-right:5px;font-weight: bold;">
                                <label style="float:right;">
                                """ + self.format_money_value(month_total) + """
                                </label>
                            </td>
                            <td style="border:1px solid #000;padding-left:5px;padding-right:5px;font-weight: bold;">
                                <label style="float:right;">
                                """ + self.format_money_value(year_total) + """
                                </label>
                            </td></tr>""" + """</tbody> </table> """
                emailContent = emailContent.replace('[[INCREMENT_OBJ_TABLE]]', table_tag)
                emailContent = emailContent.replace('[[OFFERED_CTC]]', str(self.format_money_value(year_total)))
                year_total_in_words = empObj.company_id.currency_id.amount_to_text(year_total)
                year_total_in_words = " ".join(word.capitalize() for word in year_total_in_words.split())
                emailContent = emailContent.replace('[[OFFERED_CTC_IN_WORDS]]', year_total_in_words)
            else:
                emailContent = emailContent.replace('[[INCREMENT_OBJ_TABLE]]', '')

        # User Vals
        if 'userVals' in dataObj and dataObj['userVals']:
            if 'login' in dataObj['userVals'] and dataObj['userVals']['login']:
                emailContent = emailContent.replace('[[USERNAME]]', str(dataObj['userVals']['login']).replace(u'\xa0', u' ') or '')
            if 'password' in dataObj['userVals'] and dataObj['userVals']['password']:
                emailContent = emailContent.replace('[[PASSWORD]]', str(dataObj['userVals']['password']) or '')

        # Xploria Mail Credentials
        if 'xploria_mail_credentials' in dataObj and dataObj['xploria_mail_credentials']:
            if 'url' in dataObj['xploria_mail_credentials'] and dataObj['xploria_mail_credentials']['url']:
                emailContent = emailContent.replace('[[ONE_COM_URL]]', dataObj['xploria_mail_credentials']['url'] or '')
            if 'xploria_mail_password' in dataObj['xploria_mail_credentials'] and dataObj['xploria_mail_credentials']['xploria_mail_password']:
                emailContent = emailContent.replace('[[ONE_COM_PASSWORD]]', dataObj['xploria_mail_credentials']['xploria_mail_password'] or '')
            if 'personal_email' in dataObj['xploria_mail_credentials'] and dataObj['xploria_mail_credentials']['personal_email']:
                emailContent = emailContent.replace('[[ONE_COM_LOGIN]]', dataObj['xploria_mail_credentials']['personal_email'] or '')

        if ('leaveObj' in dataObj and dataObj['leaveObj']) or ('wfhObj' in dataObj and dataObj['wfhObj']):
            if 'leaveObj' in dataObj and dataObj['leaveObj']:
                leaveObj = dataObj['leaveObj']
                emailContent = emailContent.replace('[[TYPE]]', "leave")
                emailContent = emailContent.replace('[[SUBJECT_TYPE]]', "Leave")
                leaveTypeObj = self.env['leave.type'].search([('id', '=', leaveObj.leave_type_id.id)])
                emailContent = emailContent.replace('[[IS_LEAVE_TYPE_AVAIL]]', "Leave Type: [[LEAVE_TYPE]]")
                emailContent = emailContent.replace('[[LEAVE_TYPE]]', leaveTypeObj.name or '')
            elif 'wfhObj' in dataObj and dataObj['wfhObj']:
                leaveObj = dataObj['wfhObj']
                emailContent = emailContent.replace('[[IS_LEAVE_TYPE_AVAIL]]', '')
                emailContent = emailContent.replace('[[TYPE]]', "WFH")
                emailContent = emailContent.replace('[[SUBJECT_TYPE]]', "Work From Home")

            emailContent = emailContent.replace('[[LEAVE_FROM_DATE]]', self.env['employee.profile'].convert_datetime_field(leaveObj.from_date, self.env.user).split(' ')[0] or '')
            emailContent = emailContent.replace('[[LEAVE_TO_DATE]]', self.env['employee.profile'].convert_datetime_field(leaveObj.to_date, self.env.user).split(' ')[0] or '')
            emailContent = emailContent.replace('[[LEAVE_DAYS]]', str(leaveObj.no_of_days) or '')
            emailContent = emailContent.replace('[[LEAVE_REASON]]', str(leaveObj.leave_reason) or '')
            emailContent = emailContent.replace('[[LEAVE_REJECTION_REASON]]', str(leaveObj.rejected_reason) or '')

        if 'exitObj' in dataObj and dataObj['exitObj']:
            exitObj = dataObj['exitObj']
            relieving_date = self.custom_strftime('{S} %B %Y', exitObj['relieving_date'])
            emailContent = emailContent.replace('[[RELIEVING_DATE]]', relieving_date or '[[RELIEVING_DATE]]')

        if 'ytdDetails' in dataObj and dataObj['ytdDetails']:
            ytd_earnings_deductions_body = ''
            total_ytd_earnings = 0
            total_ytd_deductions = 0
            ytdDetails = dataObj['ytdDetails']
            ytdEarningsDetailsDict = ytdDetails['ytdEarningsDict']
            ytdDeductionsDetailsDict = ytdDetails['ytdDeductionsDict']

            for ytd_earning, ytd_deduction in zip_longest(ytdEarningsDetailsDict.items(), ytdDeductionsDetailsDict.items()):
                ytd_earnings_deductions_body_row = ''' <tr class="border-black" style="border:1px solid #000;font-family:Times New Roman, Times, serif;line-height: 5px;font-size: 12px;"> '''
                if ytd_earning != None:
                    if 'display_none' not in ytd_earning[0]:
                        ytd_earnings_deductions_body_row += '''
                                <td class="text-left">{0}</td>
                                <td>
                                  <div style="float:left;width:50%;">[[CURRENCY_SYMBOL]]</div>
                                  <div style="float:right;width:50%;" align="right">{1}</div>
                                </td> 
                        '''.format(ytd_earning[0], self.format_money_value(ytd_earning[1]) if ytd_earning[1] != 0 else '-')
                        total_ytd_earnings = total_ytd_earnings + ytd_earning[1]
                else:
                    ytd_earnings_deductions_body_row += '''<td></td><td></td>'''

                if ytd_deduction != None:
                    if 'display_none' not in ytd_deduction[0]:
                        ytd_earnings_deductions_body_row += '''
                                <td class="text-left">{0}</td>
                                    <td>
                                      <div style="float:left;width:50%;">[[CURRENCY_SYMBOL]]</div>
                                      <div style="float:right;width:50%;" align="right">{1}</div>
                                    </td>
                        '''.format(ytd_deduction[0], self.format_money_value(ytd_deduction[1]) if ytd_deduction[1] != 0 else '-')
                        total_ytd_deductions = total_ytd_deductions + ytd_deduction[1]
                else:
                    ytd_earnings_deductions_body_row += '''<td></td><td></td>'''
                ytd_earnings_deductions_body_row += '</tr>'
                ytd_earnings_deductions_body += ytd_earnings_deductions_body_row
            emailContent = emailContent.replace('[[PS_YTD_EARNINGS_DEDUCTION_ROW]]', ytd_earnings_deductions_body)
            emailContent = emailContent.replace('[[PS_YTD_GROSS_EARNINGS]]', self.format_money_value(total_ytd_earnings) if total_ytd_earnings > 0 else '-')  # str(total_ytd_earnings)
            emailContent = emailContent.replace('[[PS_YTD_GROSS_DEDUCTIONS]]', self.format_money_value(total_ytd_deductions) if total_ytd_deductions > 0 else '-')  # str(total_ytd_deductions)
            emailContent = emailContent.replace('[[PS_YTD_NET_TOTAL]]', self.format_money_value(total_ytd_earnings - total_ytd_deductions) if (total_ytd_earnings - total_ytd_deductions) > 0 else '-')  # str(total_ytd_earnings - total_ytd_deductions)
            total_ytd_net_pay_in_words = empObj.company_id.currency_id.amount_to_text(total_ytd_earnings - total_ytd_deductions)
            total_ytd_net_pay_in_words = " ".join(word.capitalize() for word in total_ytd_net_pay_in_words.split())
            emailContent = emailContent.replace('[[PS_YTD_NET_TOTAL_IN_WORDS]]', total_ytd_net_pay_in_words + ' Only')

        if 'payslipObj' in dataObj and dataObj['payslipObj']:
            payslipObj = dataObj['payslipObj']
            period = payslipObj.fiscalperiod_id.code
            payslipEarnings = json.loads(payslipObj.earnings_data)
            payslipDeductions = json.loads(payslipObj.deductions_data)
            payslipTaxExemptions = json.loads(payslipObj.tax_exemptions_data)
            payslipTaxDeductions = json.loads(payslipObj.tax_deductions_data)
            month = period.split('/')[0]
            year = period.split('/')[1]
            month_name = calendar.month_name[int(month)]
            emailContent = emailContent.replace('[[PS_DESIGNATION]]', payslipObj.employee_designation or '&nbsp;')
            emailContent = emailContent.replace('[[WORK_LOCATION]]', payslipObj.employee_location or '&nbsp;')
            emailContent = emailContent.replace('[[PS_WORKING_DAYS]]', str(int(payslipObj.no_of_working_days)) or '&nbsp;')
            emailContent = emailContent.replace('[[PS_DAYS_PRESENT]]', str(int(payslipObj.no_of_days_present)) or '&nbsp;')
            emailContent = emailContent.replace('[[SCHEME_OPTED]]', payslipObj.scheme_opted or 'Old')

            emailContent = emailContent.replace('[[EMPLOYEE_PAYSLIP_NAME]]', payslipObj.employee_name or employee_full_name or '&nbsp;')

            emailContent = emailContent.replace('[[PS_PAN]]', employee_pan_number or '&nbsp;')
            emailContent = emailContent.replace('[[PS_BANK_NAME]]', payslipObj.employee_bank_name or '&nbsp;')
            emailContent = emailContent.replace('[[PS_BANK_ACCOUNT_NO]]', str(payslipObj.employee_bank_acc_number) if payslipObj.employee_bank_acc_number else '&nbsp;')
            emailContent = emailContent.replace('[[PS_IFSC_CODE]]', payslipObj.employee_bank_ifsc_code or '&nbsp;')
            emailContent = emailContent.replace('[[PS_MONTH]]', (str(month_name[:3]) + "-" + year[2:]) or '&nbsp;')

            regular_earnings_deductions_body = ''
            tax_exemptions_deductions_body = ''
            total_regular_earnings = 0
            total_regular_deductions = 0
            total_tax_exemptions = 0
            total_tax_deductions = 0
            for earning, deduction in zip_longest(payslipEarnings.items(), payslipDeductions.items()):
                regular_earnings_deductions_body_row = ''' <tr class="border-black" style="border:1px solid #000;font-family:Times New Roman, Times, serif;line-height: 5px;font-size: 12px;"> '''
                if earning != None:
                    if 'display_none' not in earning[0]:
                        if payslipObj.employee_id.employee_type_id.name == 'External Consultant':
                            regular_earnings_deductions_body_row += '''
                                <tr style="border:1px solid #000;"><td colspan="2" style="border-right:1px solid #000;font-family: Lucida Grande, Helvetica, Verdana, Arial, sans-serif;font-size: 14px;line-height: 20px;" class="text-left">{0}</td>
                                <td colspan="2" style="font-family: Lucida Grande, Helvetica, Verdana, Arial, sans-serif;font-size: 14px;line-height: 20px;" >
                                  <div style="float:left;width:50%;"></div>
                                  <div style="float:right;width:50%;" align="right">{1}</div>
                                </td></tr>
                            '''.format(earning[0], self.format_money_value(earning[1]) if earning[1] != 0 else '-')
                        else:
                            regular_earnings_deductions_body_row += '''
                                    <td style="font-family: Lucida Grande, Helvetica, Verdana, Arial, sans-serif;font-size: 14px;line-height: 20px;" class="text-left">{0}</td>
                                    <td style="font-family: Lucida Grande, Helvetica, Verdana, Arial, sans-serif;font-size: 14px;line-height: 20px;" >
                                      <div style="float:left;width:50%;">[[CURRENCY_SYMBOL]]</div>
                                      <div style="float:right;width:50%;" align="right">{1}</div>
                                    </td>
                            '''.format(earning[0], self.format_money_value(earning[1]) if earning[1] != 0 else '-')
                    total_regular_earnings = total_regular_earnings + earning[1]
                else:
                    regular_earnings_deductions_body_row += '''<td></td><td></td>'''

                if deduction != None:
                    if 'display_none' not in deduction[0]:
                        if payslipObj.employee_id.employee_type_id.name == 'External Consultant':
                            regular_earnings_deductions_body_row += '''
                                    <tr style="border:1px solid #000;"><td colspan="2" style="border-right:1px solid #000;font-family: Lucida Grande, Helvetica, Verdana, Arial, sans-serif;font-size: 14px;line-height: 20px;" class="text-left">{0}</td>
                                    <td colspan="2" style="font-family: Lucida Grande, Helvetica, Verdana, Arial, sans-serif;font-size: 14px;line-height: 20px;" >
                                      <div style="float:left;width:50%;"></div>
                                      <div style="float:right;width:50%;" align="right">{1}</div>
                                    </td></tr>
                            '''.format(deduction[0], self.format_money_value(deduction[1]) if deduction[1] != 0 else '-')
                        else:
                            regular_earnings_deductions_body_row += '''
                                    <td style="font-family: Lucida Grande, Helvetica, Verdana, Arial, sans-serif;font-size: 14px;line-height: 20px;" class="text-left">{0}</td>
                                    <td style="font-family: Lucida Grande, Helvetica, Verdana, Arial, sans-serif;font-size: 14px;line-height: 20px;" >
                                      <div style="float:left;width:50%;">[[CURRENCY_SYMBOL]]</div>
                                      <div style="float:right;width:50%;" align="right">{1}</div>
                                    </td>
                            '''.format(deduction[0], self.format_money_value(deduction[1]) if deduction[1] != 0 else '-')
                    total_regular_deductions = total_regular_deductions + deduction[1]
                else:
                    regular_earnings_deductions_body_row += '''<td></td><td></td>'''
                regular_earnings_deductions_body_row += '</tr>'
                regular_earnings_deductions_body += regular_earnings_deductions_body_row
            emailContent = emailContent.replace('[[PS_EARNINGS_DEDUCTION_ROW]]', regular_earnings_deductions_body)
            emailContent = emailContent.replace('[[PS_REGULAR_GROSS_EARNINGS]]', self.format_money_value(total_regular_earnings) if total_regular_earnings != 0 else '-')  # str(total_regular_earnings)
            emailContent = emailContent.replace('[[PS_REGULAR_GROSS_DEDUCTIONS]]', self.format_money_value(total_regular_deductions) if total_regular_deductions != 0 else '-')  # str(total_regular_deductions)
            emailContent = emailContent.replace('[[PS_REGULAR_NET_TOTAL]]', self.format_money_value(total_regular_earnings - total_regular_deductions) if (total_regular_earnings - total_regular_deductions) != 0 else '-')  # str(total_regular_earnings - total_regular_deductions)
            # total_regular_net_pay_in_words = num2words(number=total_regular_earnings - total_regular_deductions, lang = 'en')
            total_regular_net_pay_in_words = empObj.company_id.currency_id.amount_to_text(total_regular_earnings - total_regular_deductions)
            total_regular_net_pay_in_words = " ".join(word.capitalize() for word in total_regular_net_pay_in_words.split())
            emailContent = emailContent.replace('[[PS_REGULAR_NET_TOTAL_IN_WORDS]]', total_regular_net_pay_in_words.replace('Rupees', '') + ' Only' if payslipObj.employee_id.employee_type_id.name == 'External Consultant' else total_regular_net_pay_in_words + ' Only')

            for exemptions, deductions in zip_longest(payslipTaxExemptions.items(), payslipTaxDeductions.items()):
                tax_exemptions_deductions_body_row = ''' <tr class="border-black" style="border:1px solid #000;font-family:Times New Roman, Times, serif;line-height: 5px;font-size: 12px;"> '''
                tax_exemptions_deductions_body_row_td = ''
                if exemptions != None:
                    if 'display_none' not in exemptions[0]:
                        tax_exemptions_deductions_body_row_td += '''
                                <td class="text-left">{0}</td>
                                <td>
                                  <div style="float:left;width:50%;">[[CURRENCY_SYMBOL]]</div>
                                  <div style="float:right;width:50%;" align="right">{1}</div>
                                </td>
                        '''.format(exemptions[0], self.format_money_value(exemptions[1]) if exemptions[1] else '-')
                        total_tax_exemptions = total_tax_exemptions + (exemptions[1] if exemptions[1] else 0.0)
                else:
                    tax_exemptions_deductions_body_row_td += '''<td></td><td></td>'''

                if deductions != None:
                    if 'display_none' not in deductions[0]:
                        tax_exemptions_deductions_body_row_td += '''
                                <td class="text-left">{0}</td>
                                <td>
                                  <div style="float:left;width:50%;">[[CURRENCY_SYMBOL]]</div>
                                  <div style="float:right;width:50%;" align="right">{1}</div>
                                </td>
                        '''.format(deductions[0], self.format_money_value(deductions[1]) if deductions[1] else '-')
                        total_tax_deductions = total_tax_deductions + (deductions[1] if deductions[1] else 0.0)
                else:
                    tax_exemptions_deductions_body_row_td += '''<td></td><td></td>'''
                if tax_exemptions_deductions_body_row_td != '<td></td><td></td>':
                    tax_exemptions_deductions_body_row = tax_exemptions_deductions_body_row + tax_exemptions_deductions_body_row_td + '</tr>'
                tax_exemptions_deductions_body += tax_exemptions_deductions_body_row
            emailContent = emailContent.replace('[[PS_EMPLOYEE_TAX_DEDUCTION_ROW]]', tax_exemptions_deductions_body)
            emailContent = emailContent.replace('[[PS_EMPLOYEE_TAX_TOTAL_EXEMPTIONS]]', self.format_money_value(total_tax_exemptions) if total_tax_exemptions != 0 else '-')  # str(total_tax_exemptions)
            emailContent = emailContent.replace('[[PS_EMPLOYEE_TAX_TOTAL_DEDUCTIONS]]', self.format_money_value(
                total_tax_deductions) if total_tax_deductions != 0 else '-')  # str(total_tax_deductions)  # emailContent = emailContent.replace('[[PS_TAX_NET_TOTAL]]',str(total_tax_exemptions - total_tax_deductions) if (total_tax_exemptions - total_tax_deductions) > 0 else ' ')  # total_tax_net_pay_in_words = num2words(number=total_tax_exemptions - total_tax_deductions, lang = 'en')   # total_tax_net_pay_in_words = " ".join(word.capitalize() for word in total_tax_net_pay_in_words.split())  # emailContent = emailContent.replace('[[PS_TAX_NET_TOTAL_IN_WORDS]]', total_tax_net_pay_in_words +' Only')

        emailContent = emailContent.replace('[[DOWNLOAD_REPORT_URL]]', download_url or '')
        if empObj:
            emailContent = emailContent.replace('[[CURRENCY_SYMBOL]]', empObj.company_id.currency_id.symbol or '')

        if empObj and 'initiated_datetime' in empObj and empObj['initiated_datetime'] and isinstance(empObj['initiated_datetime'], datetime.datetime):
            emailContent = emailContent.replace('[[INITIATED_ON]]', empObj['initiated_datetime'].strftime("%d %B, %Y") or '')

        if 'reimburseObj' in dataObj and dataObj['reimburseObj']:
            emailContent = emailContent.replace('[[REIMBURSEMENT_ID]]', dataObj['reimburseObj'].reimbursement_id or '')
            emailContent = emailContent.replace('[[EMPLOYEE_NAME]]', dataObj['empObj'].first_name or '')
            emailContent = emailContent.replace('[[BILL_NUMBER]]', dataObj['reimburseObj'].bill_number or '')
            emailContent = emailContent.replace('[[TOTAL_TAX_AMOUNT]]', str(dataObj['reimburseObj'].total_tax_amount) or '')
            emailContent = emailContent.replace('[[TOTAL_AMOUNT]]', str(dataObj['reimburseObj'].total_amount) or '')
            emailContent = emailContent.replace('[[BILL_ATTACHMENT_FILE_NAME]]', str(dataObj['reimburseObj'].bill_attachment_file_name) or '')
            emailContent = emailContent.replace('[[TAX_STATUS]]', str(dataObj['reimburseObj'].tax_status) or '')
            emailContent = emailContent.replace('[[CGST_AMOUNT]]', str(dataObj['reimburseObj'].cgst_amount) or '')
            emailContent = emailContent.replace('[[SGST_AMOUNT]]', str(dataObj['reimburseObj'].sgst_amount) or '')
            emailContent = emailContent.replace('[[IGST_AMOUNT]]', str(dataObj['reimburseObj'].igst_amount) or '')
            emailContent = emailContent.replace('[[CUSTOMER_NAME]]', str(dataObj['reimburseObj'].customer_name) or '')
            emailContent = emailContent.replace('[[CUSTOMER_GST_NUMBER]]', str(dataObj['reimburseObj'].customer_gst_number) or '')
            emailContent = emailContent.replace('[[CUSTOMER_ADDRESS]]', str(dataObj['reimburseObj'].customer_address) or '')
            emailContent = emailContent.replace('[[DESCRIPTION]]', str(dataObj['reimburseObj'].description) or '')
            if 'invoice_date' in dataObj['reimburseObj'] and dataObj['reimburseObj'].invoice_date and isinstance(dataObj['reimburseObj'].invoice_date, datetime.datetime):
                emailContent = emailContent.replace('[[INVOICE_DATETIME]]', str(dataObj['reimburseObj'].invoice_date.strftime("%d %B, %Y")) or '')
            if 'submitted_datetime' in dataObj['reimburseObj'] and dataObj['reimburseObj'].submitted_datetime and isinstance(dataObj['reimburseObj'].submitted_datetime, datetime.datetime):
                emailContent = emailContent.replace('[[SUBMITTED_DATETIME]]', str(dataObj['reimburseObj'].submitted_datetime.strftime("%d %B, %Y")) or '')
            if 'approved_datetime' in dataObj['reimburseObj'] and dataObj['reimburseObj'].approved_datetime and isinstance(dataObj['reimburseObj'].approved_datetime, datetime.datetime):
                emailContent = emailContent.replace('[[APPROVED_DATETIME]]', str(dataObj['reimburseObj'].approved_datetime.strftime("%d %B, %Y")) or '')
            if 'rejected_datetime' in dataObj['reimburseObj'] and dataObj['reimburseObj'].rejected_datetime and isinstance(dataObj['reimburseObj'].rejected_datetime, datetime.datetime):
                emailContent = emailContent.replace('[[REJECTED_DATETIME]]', str(dataObj['reimburseObj'].rejected_datetime.strftime("%d %B, %Y")) or '')
        return emailContent

    def format_money_value(self, valuestr):
        if valuestr:
            parts = str("%.2f" % float(valuestr)).split('.')
            lang_grouping, thousands_sep, decimal_point = self.env['res.lang'].with_context(active_test=False).search([('code', '=', 'en_IN')])._data_get(True)
            eval_lang_grouping = literal_eval(lang_grouping)
            parts[0] = intersperse(parts[0], eval_lang_grouping, thousands_sep)[0]
            return decimal_point.join(parts)
        return ''

    @api.model
    def get_user_signature(self, signature):
        regex = re.compile(r'src="(.*?)"')
        if signature:
            match_object = regex.findall(signature)
            for word in match_object:
                if word.startswith("/web/image/"):
                    image_id = int(word.split('/')[3].split('-')[0])
                    image = self.env['ir.attachment'].browse(image_id)
                    result_image = self.env['ir.attachment']._file_read(image.store_fname)
                    img_string = "data:" + image.mimetype + ";base64," + base64.b64encode(result_image).decode('utf-8')
                    signature = signature.replace(word, img_string)
            return signature
        return ''

    @api.model
    def get_admin_email(self):
        cr = self.env.cr
        email_from = ''
        email_signature = ''
        email_cc = []
        # admin_login = self.env['res.users'].search_read(['&',('groups_id.name','=','Administrator'),('groups_id.category_id.name','=','Employment Verification')],order='id asc',fields=['login','signature'])
        cr.execute("""
                SELECT pt.name,pt.email as login,res.signature
                FROM res_users res
                JOIN res_partner pt on pt.id = res.partner_id
                JOIN res_groups_users_rel rel on res.id = rel.uid
                JOIN res_groups grp on grp.id = rel.gid
                JOIN ir_module_category cat on cat.id = grp.category_id
                WHERE cat.name = 'HRMS' and grp.name = 'Administrator'
                ORDER BY res.id asc
            """)
        admin_login = cr.dictfetchall()
        result = {}
        if admin_login:
            if len(admin_login) > 1:
                for index in range(0, len(admin_login)):
                    if index == 0:
                        # email_from =  admin_login[index]['login']
                        email_from = tools.formataddr((admin_login[index]['name'], admin_login[index]['login'] or u"False"))
                        email_signature = admin_login[index]['signature']
                        # email_cc.append('<'+admin_login[index]['login']+'>')
                        email_cc.append(tools.formataddr((admin_login[index]['name'], admin_login[index]['login'] or u"False")))
                    else:
                        email_cc.append(tools.formataddr((admin_login[index]['name'], admin_login[index]['login'] or u"False")))
                result.update({'email_from': email_from, 'email_cc': email_cc, 'email_signature': email_signature})
            else:
                # email_from = admin_login[0]['login']
                email_from = tools.formataddr((admin_login[0]['name'], admin_login[0]['login'] or u"False"))
                # email_cc.append('<'+admin_login[0]['login']+'>')
                email_cc.append(tools.formataddr((admin_login[0]['name'], admin_login[0]['login'] or u"False")))
                email_signature = admin_login[0]['signature']
                result.update({'email_from': email_from, 'email_cc': email_cc, 'email_signature': email_signature})
            return result
        return result

    @api.model
    def send_mail_candidate(self, data):
        cr = self.env.cr
        if data:
            # SENDER_ID = 'Xploria Admin'
            cr.execute("select id, smtp_user from ir_mail_server where name = 'Xploria Admin'")
            mail_server_result = cr.fetchone()
            # sender_details = self.get_admin_email()
            emailIDs = []
            if 'is_birthday_wish_mail' in data and data['is_birthday_wish_mail']:
                employee_obj_email_ids = self.env['employee.profile'].sudo().search_read([('id', 'in', tuple([int(i) for i in data.get('email_to')]))], fields=['email'])
                for employee_mail in employee_obj_email_ids:
                    emailIDs.append('<' + employee_mail['email'] + '>')
            else:
                emailIDs.append('<' + data.get('email_to') + '>')

            if mail_server_result:  # and sender_details:
                mail_server = mail_server_result[0]
                sender_name = mail_server_result[1]
                # user_sender_email  = self.env.user.partner_id.email
                # user_sender_email = sender_name  # sender_details['email_from']
                employee_obj = self.env['employee.profile'].browse(int(data.get('employee_id')))
                reply_to = employee_obj.email
                email_body = data.get('email_body')
                email_body = email_body.replace('disabled="true"', '')
                try:
                    mail_obj = self.env['mail.mail']
                    mail_ids = []
                    cr.execute("""SELECT key, value FROM ir_config_parameter WHERE key = 'custom.email.address' """)
                    custom_email_address = cr.dictfetchone()
                    if custom_email_address:
                        custom_email_address = custom_email_address['value']
                    else:
                        custom_email_address = "Xploria Admin"
                    values = {'state': 'outgoing', 'auto_delete': 'TRUE', 'subject': data.get('email_subject') or '',
                              'body_html': email_body, 'email_to': emailIDs,  # data.get('email_to'),
                              'email_cc': data.get('email_cc') or '',  # 'email_cc':sender_details['email_cc'],
                              'email_from': tools.formataddr((custom_email_address, sender_name or u"False")),
                              'mail_server_id': mail_server}

                    current_time = datetime.datetime.now()
                    mail_id = mail_obj.sudo().create(values)
                    if data.get('reply_to', False):
                        mail_id.mail_message_id.reply_to = reply_to
                    mail_new_obj = mail_id
                    ir_attachment = self.env['ir.attachment']
                    attachments = []
                    attachment_ids = []
                    correspondence_attachment = []
                    for file in data.get('attachment'):
                        attachments.append((file.get('file_name'), file.get('file_content')))
                        correspondence_attachment.append({'name': file.get('file_name'), 'attachment_file': file.get('file_content')})
                    for attachment in attachments:
                        attachment_data = {'name': attachment[0],
                                           'datas': attachment[1],
                                           'res_model': 'mail.message',
                                           'res_id': mail_new_obj.mail_message_id.id, }
                        attachment_ids.append(ir_attachment.create(attachment_data).id)
                    if attachment_ids:
                        values['attachment_ids'] = [(6, 0, attachment_ids)]
                        mail_id.write({'attachment_ids': [(6, 0, attachment_ids)]})
                    mail_ids += [mail_id, ]
                    mail_obj.send(mail_ids)

                    curr_mail_correspondance = {"employee_id": employee_obj.id, "mail_sender": sender_name, "mail_subject": data.get('email_subject') or '', "mail_body": data.get('email_body'), "mail_to": data.get('email_to'), "mail_cc": data.get('email_cc', ''), "mail_date_sent": current_time, "company_id": employee_obj.company_id.id}
                    curr_id = self.create(curr_mail_correspondance)
                    correspondence_attachment_ids = []
                    if correspondence_attachment:
                        for c_attachment in correspondence_attachment:
                            c_id = self.env['employee.mail.correspondence.attachment'].create(c_attachment).id
                            correspondence_attachment_ids.append(c_id)
                        curr_id.write({"attachments": [(6, 0, correspondence_attachment_ids)]})
                    return True
                except Exception as e:
                    logging.info(e)
                    logging.info(traceback.format_exc())
                    return False
            else:
                logging.info("Mail Server not configured")
                logging.info(traceback.format_exc())
        return False


class employee_mail_correspondence_attachment(models.Model):
    _name = 'employee.mail.correspondence.attachment'
    _description = "Employee Mail Correspondence Attachments"

    name = fields.Char(string='File Name', required=True)
    attachment_file = fields.Binary(string='File Content')
    correspondence_id = fields.Many2one('employee.mail.correspondence', 'Correspondence')


class EmployeeAuditTrail(models.Model):
    _name = "employee.audit.trail"
    _description = "Employee Audit Trail"
    _rec_name = 'employee_id'
    _order = 'last_modified_datetime desc'

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict')
    field_description = fields.Char(string='Field Description', index=True)
    field_code = fields.Char("Field Code", index=True)
    value_from = fields.Char(string='Value From')
    value_to = fields.Char(string='Value To')
    user_id = fields.Many2one('res.users', string='Updated User')
    last_modified_datetime = fields.Datetime(string='Updated Date Time')
    remarks = fields.Text(string='Remarks')
    action = fields.Selection(AUDIT_ACTION, "Audit Action", default='Edit')


class EmailTemplates(models.Model):
    _name = "email.template"
    _description = "Email Template"

    name = fields.Char(string='Name', required=True)
    description = fields.Text(string='Description')
    date = fields.Datetime(string='Last Modified', default=lambda *a: datetime.datetime.now().strftime('%Y-%m-%d'), )
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    email_subject = fields.Char(string='Subject')
    email_body = fields.Html(string='Body')
    active = fields.Boolean(string='Active', default=True)
    category_id = fields.Many2one('email.template.category', "Category ID")
    is_template = fields.Boolean("Use it as template", default=False)

    _sql_constraints = [('name_uniq', 'unique (name, company_id, active)', "The Name must be unique for active templates."), ]

    # @api.returns('self', lambda value: value.id)
    # def copy(self, default=None):
    #     self.ensure_one()
    #     default = dict(default or {})
    #     if 'name' not in default:
    #         default['name'] = _("%s (copy)") % (self.name)
    #     return super(EmailTemplates, self).copy(default=default)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(EmailTemplates, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class email_template_category(models.Model):
    _name = 'email.template.category'
    _rec_name = 'code'
    _order = 'sequence asc'
    _description = "Email Template Category"

    code = fields.Char("Category", required=True)
    description = fields.Text('Description')
    active = fields.Boolean('Active', default=True)
    sequence = fields.Integer("Sequence", default=1)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    is_template = fields.Boolean("Use it as template", default=False)

    _sql_constraints = [('code_uniq', 'unique (code, company_id)', "The Category must be unique."), ]

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(email_template_category, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class res_specialization_details(models.Model):
    _name = "res.specialization.details"
    _description = "Degree Specialization Details"
    _order = 'sequence'

    sequence = fields.Integer("Sequence", default=0, required=True)
    name = fields.Char("Specialization", required=True)
    active = fields.Boolean("Active", default=True)
    degree_id = fields.Many2one("res.degree.header", string="Degree ID", required=True)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(res_specialization_details, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class res_degree_header(models.Model):
    _name = 'res.degree.header'
    _description = "Degree Header Details"
    _order = 'sequence'
    _rec_name = 'course_full_name'

    specialization_ids = fields.One2many("res.specialization.details", "degree_id", string="Specialization ID", required=True)
    course_full_name = fields.Char("Course Full Name", required=True)
    course_short_name = fields.Char("Course Short Name", required=True)
    degree_type = fields.Selection([('Under Graduation', 'Under Graduation'), ('Post Graduation', 'Post Graduation'), ('Secondary Education', 'Secondary Education'), ('Higher Education', 'Higher Education')], 'Degree Type', default='Under Graduation')
    active = fields.Boolean("Active", default=True)
    sequence = fields.Integer("Sequence", default=0, required=True)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(res_degree_header, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class payslip_components(models.Model):
    _name = 'payslip.components'
    _description = "Payslip Components"
    _order = 'sequence'

    name = fields.Char("Name", required=True)
    is_earnings = fields.Boolean("Is Earnings")
    is_deduction = fields.Boolean("Is Deduction")
    active = fields.Boolean("Active", default=True)
    sequence = fields.Integer("Sequence", default=0, required=True)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    is_template = fields.Boolean("Use it as template", default=False)


    @api.model
    def create(self, vals):
        # put today’s date if the caller didn’t pass one
        vals.setdefault("date", date.today())
        return super().create(vals)
    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(payslip_components, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class account_fiscalyear(models.Model):
    _name = 'account.fiscalyear'
    _description = "Account Fiscal Year"
    _order = 'date_start desc'

    name = fields.Char("Name", required=True, size=64)
    code = fields.Char("Code", required=True, size=6)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    date_start = fields.Date("Start Date")
    date_stop = fields.Date("End Date")
    period_ids = fields.One2many('account.period', 'fiscal_year_id', 'Periods')
    is_template = fields.Boolean("Use it as template", default=False)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        context = self.env.context
        result = super(account_fiscalyear, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result

    @api.model
    def create(self,val):
        fyids = self.search([('date_stop', '>=', val['date_start']), ('date_start', '<=', val['date_stop']), ('company_id', '=', val['company_id'])])
        intersection_flag = True
        if fyids:
            intersection_flag = False
        if intersection_flag:
            rec = super(account_fiscalyear, self).create(val)
            return rec
        else:
            raise ValidationError(_("The Fiscal Year is Invalid. This Fiscal Year is Merging with Some Other Fiscal Year"))

    def unlink(self):
        if self:
            for data in self:
                data.period_ids.unlink()
        res = super(account_fiscalyear, self).unlink()
        return res

    @api.constrains('date_start', 'date_stop')
    def _validate_fiscalyear_dates(self):
        for record in self:
            if record.date_stop < record.date_start:
                raise ValidationError(_("The start date of a fiscal year must precede its end date."))
        return

    def get_current_fiscalyear(self, dt=None, exception=True):
        context = dict(self.env.context)
        res = self.with_context(context).finds(dt, exception)
        return res and res[0] or False

    def create_newFiscalYear(self):
        cr = request.env.cr
        cr.execute("""select company_id, max(date_stop) from account_fiscalyear group by company_id""")
        vals = cr.fetchall()
        for val in vals:
            fyObj = self.env['account.fiscalyear'].sudo().search([('company_id', '=', val[0]), ('date_stop', '=', val[1])])
            fyObjId = fyObj.id
            cr.execute("""select max(date_start) from account_period where fiscal_year_id = {0}""".format(fyObjId))
            max_period = cr.fetchone()
            max_period_date = max_period[0]  # max period date of the latest fiscalyear of a company
            next_period_date = (datetime.datetime.utcnow() + relativedelta(days=1)).date()  # next period(First day of the next month)
            if next_period_date > max_period_date:
                fy_date_start = fyObj.date_stop + relativedelta(days=1)
                fy_date_stop = fy_date_start + relativedelta(years=1, days=-1)
                code1 = str(fy_date_start.year)
                code1 = code1[2:]
                code2 = str(fy_date_stop.year)
                code2 = code2[2:]
                code = code1 + '-' + code2
                name = code
                dataObj = {'name': name, 'code': code, 'date_start': fy_date_start, 'date_stop': fy_date_stop, 'company_id': fyObj.company_id.id}
                newFiscalYearObj = self.create(dataObj)
                newFiscalYearObj.create_period()
        return True

    def finds(self, dt=None, exception=True):
        uid = self.env.user.id
        context = dict(self.env.context)
        if context is None:
            context = dict()
        if not dt:
            dt = fields.Date.context_today(self)
        args = [('date_start', '<=', dt), ('date_stop', '>=', dt)]
        if context.get('company_id', False):
            company_id = context['company_id']
        else:
            company_id = self.env['res.users'].with_context(context).browse(uid).company_id.id
        args.append(('company_id', '=', company_id))
        ids = self.with_context(context).search(args)
        if not ids:
            if exception:
                raise UserError(_('There is no fiscal year defined for this date.\nPlease create one from the configuration.'))
            else:
                return []
        return ids

    def create_period3(self):
        return self.create_period(3)

    def create_period(self, interval=1):
        ids = self.ids
        period_obj = self.env['account.period']
        for fy in self.browse(ids):
            ds = datetime.datetime.strptime(str(fy.date_start), '%Y-%m-%d').date()
            # period_obj.create({
            #         'name':  "%s %s" % (_('Opening Period'), ds.strftime('%Y')),
            #         'code': ds.strftime('00/%Y'),
            #         'date_start': ds,
            #         'date_stop': ds,
            #         'special': True,
            #         'fiscalyear_id': fy.id,
            #     })
            while ds < fy.date_stop:
                de = ds + relativedelta(months=interval, days=-1)

                if de > fy.date_stop:
                    de = datetime.datetime.strptime(str(fy.date_stop), '%Y-%m-%d').date()
                period_obj.create({'name': ds.strftime('%m/%Y'), 'code': ds.strftime('%m/%Y'), 'date_start': ds.strftime('%Y-%m-%d'), 'date_stop': de.strftime('%Y-%m-%d'), 'fiscal_year_id': fy.id, })
                ds = ds + relativedelta(months=interval)
        return True

    def _name_search(self, name, args=None, operator='ilike', limit=80, name_get_uid=None):
        if args is None:
            args = []
        if operator in expression.NEGATIVE_TERM_OPERATORS:
            domain = [('code', operator, name), ('name', operator, name)]
        else:
            domain = ['|', ('code', operator, name), ('name', operator, name)]
        return self._search(expression.AND([domain, args]), limit=limit, access_rights_uid=name_get_uid)


class account_period(models.Model):
    _name = 'account.period'
    _description = "Account Fiscal Period"
    _order = 'date_start desc'

    fiscal_year_id = fields.Many2one("account.fiscalyear", required=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    name = fields.Char("Name", required=True)
    code = fields.Char("Code", required=True, size=8)
    date_start = fields.Date("Start Date")
    date_stop = fields.Date("End Date")
    active = fields.Boolean("Active", default=True)

    @api.constrains('date_start', 'date_stop')
    def _validate_fiscalyear_dates(self):
        for record in self:
            if record.date_stop < record.date_start:
                raise ValidationError(_("The start date of a period must precede its end date."))
        return

    @api.constrains('date_stop')
    def _check_year_limit(self):
        for obj_period in self:
            if obj_period.fiscal_year_id.date_stop < obj_period.date_stop or obj_period.fiscal_year_id.date_stop < obj_period.date_start or obj_period.fiscal_year_id.date_start > obj_period.date_start or obj_period.fiscal_year_id.date_start > obj_period.date_stop:
                raise ValidationError(_("The period is invalid. Either some periods are overlapping or the period\'s dates are not matching the scope of the fiscal year."))
            pids = self.search([('date_stop', '>=', obj_period.date_start), ('date_start', '<=', obj_period.date_stop), ('id', '<>', obj_period.id)])
            for period in pids:
                if period.fiscal_year_id.company_id.id == obj_period.fiscal_year_id.company_id.id:
                    raise ValidationError(_("The period is invalid. Either some periods are overlapping or the period\'s dates are not matching the scope of the fiscal year.."))

    def next_period(self, period, step):
        ids = self.search([('date_start', '>', period.date_start)])
        if len(ids) >= step:
            return ids[step - 1]
        return False

    def find(self, dt=None):
        context = self.env.context
        uid = self.env.user.id
        if not dt:
            dt = fields.Date.context_today(self)
        args = [('date_start', '<=', dt), ('date_stop', '>=', dt)]
        if context.get('company_id', False):
            args.append(('company_id', '=', context['company_id']))
        else:
            company_id = self.env['res.users'].browse(uid).company_id.id
            args.append(('company_id', '=', company_id))
        result = self.search(args)
        if not result:
            raise UserError(_('There is no period defined for this date: %s.\nPlease create one.') % dt)
        return result


class ir_attachment_inherited(models.Model):
    _inherit = 'ir.attachment'

    #     @api.model
    #     def _full_path(self, path):
    #         # sanitize path
    #         path = re.sub('[.]', '', path)
    #         path = path.strip('/\\')
    #         return os.path.join(self._storage(), path)

    @api.model
    def check(self, mode, values=None):
        """ Restricts the access to an ir.attachment, according to referred mode """
        if self.env.is_superuser():
            return True
        # Always require an internal user (aka, employee) to access to a attachment
        if not (self.env.is_admin() or self.env.user.has_group('base.group_user')):
            raise AccessError(_("Sorry, you are not allowed to access this document."))
        # collect the records to check (by model)
        model_ids = defaultdict(set)  # {model_name: set(ids)}
        if self:
            # DLE P173: `test_01_portal_attachment`
            self.env['ir.attachment'].flush(['res_model', 'res_id', 'create_uid', 'public', 'res_field'])
            self._cr.execute('SELECT res_model, res_id, create_uid, public, res_field FROM ir_attachment WHERE id IN %s', [tuple(self.ids)])
            for res_model, res_id, create_uid, public, res_field in self._cr.fetchall():
                # if not self.env.is_system() and res_field:
                # raise AccessError(_("Sorry, you are not allowed to access this documentttt."))
                if public and mode == 'read':
                    continue
                if not (res_model and res_id):
                    continue
                model_ids[res_model].add(res_id)
        if values and values.get('res_model') and values.get('res_id'):
            model_ids[values['res_model']].add(values['res_id'])

        # check access rights on the records
        for res_model, res_ids in model_ids.items():
            # ignore attachments that are not attached to a resource anymore
            # when checking access rights (resource was deleted but attachment
            # was not)
            if res_model not in self.env:
                continue
            if res_model == 'res.users' and len(res_ids) == 1 and self.env.uid == list(res_ids)[0]:
                # by default a user cannot write on itself, despite the list of writeable fields
                # e.g. in the case of a user inserting an image into his image signature
                # we need to bypass this check which would needlessly throw us away
                continue
            records = self.env[res_model].browse(res_ids).exists()
            # For related models, check if we can write to the model, as unlinking
            # and creating attachments can be seen as an update to the model
            access_mode = 'write' if mode in ('create', 'unlink') else mode
            records.check_access_rights(access_mode)
            records.check_access_rule(access_mode)


class employee_document_signature(models.Model):
    _name = 'employee.document.signature'
    _description = "Employee Document Signature"

    name = fields.Char("Title", required=True)
    signature = fields.Html("Signature", required=True)
    active = fields.Boolean("Active", default=True)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    is_template = fields.Boolean("Use it as template", default=False)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(employee_document_signature, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class increment_letter_components(models.Model):
    _name = 'increment.letter.components'
    _description = "Increment Letter Components"
    _order = 'sequence'

    name = fields.Char("Name", required=True)
    display_name = fields.Char("Display Name", required=True)
    payment_type = fields.Selection([('Monthly', 'Monthly'), ('Quarterly', 'Quarterly'), ('Half Yearly', 'Half Yearly'), ('Yearly', 'Yearly')], "Payment Type", default="Yearly")
    notes = fields.Text("Notes")
    active = fields.Boolean("Active", default=True)
    sequence = fields.Integer("Sequence", default=0, required=True)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    is_template = fields.Boolean("Use it as template", default=False)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(increment_letter_components, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result

    @api.model
    def get_of_type_salary_credited(self, increment_letter_component_id):
        if increment_letter_component_id:
            payment_type = self.search_read([('id', '=', int(increment_letter_component_id))], fields=['payment_type', 'notes', 'name'])
            payment_type = payment_type[0] if payment_type else []
            return payment_type
        return False

    @api.model
    def create(self, vals):
        cr = self.env.cr
        context = dict(self.env.context)
        uid = self.env.user.id
        if 'company_id' in vals and vals['company_id']:
            companyObj = self.env['res.company'].sudo().browse(vals['company_id'])
        else:
            companyObj = self.env.company
        if 'name' in vals and vals['name']:
            display_name = 'x_' + companyObj.alias_name.lower() + '_' + vals['name'].lower().replace(" ", "_")
            col_exists = sql.column_exists(cr, 'employee_increment_letter_data', display_name)
            col_exists_in_candidate = sql.column_exists(cr, 'candidate_increment_letter_data', display_name)
            modelObj = self.env['ir.model'].search([('model', '=', 'employee.increment.letter.data')], limit=1)
            modelCandObj = self.env['ir.model'].search([('model', '=', 'candidate.increment.letter.data')], limit=1)
            if not col_exists:
                modelFieldObj = self.env['ir.model.fields'].create({'name': display_name, 'complete_name': display_name, 'model': 'employee.increment.letter.data', 'model_id': modelObj.id, 'ttype': 'float', 'copied': False, 'state': 'manual', })
                # sql.create_column(cr, 'employee_increment_letter_data', display_name, "float")
                cr.execute("""INSERT INTO ir_model_data (module, name, model, res_id, noupdate)
                VALUES ('hr_xploria', '{1}', 'ir.model.fields', {0}, false)
                ON CONFLICT (module, name)
                DO UPDATE SET (model, res_id, write_date) =
                (EXCLUDED.model, EXCLUDED.res_id, now() at time zone 'UTC') """.format(modelFieldObj.id, 'field_employee_increment_letter_data__' + display_name))

            if not col_exists_in_candidate:
                modelCandFieldObj = self.env['ir.model.fields'].create({'name': display_name, 'complete_name': display_name, 'model': 'candidate.increment.letter.data', 'model_id': modelCandObj.id, 'ttype': 'float', 'copied': False, 'state': 'manual', })
                cr.execute("""INSERT INTO ir_model_data (module, name, model, res_id, noupdate)
                VALUES ('hr_xploria', '{1}', 'ir.model.fields', {0}, false)
                ON CONFLICT (module, name)
                DO UPDATE SET (model, res_id, write_date) =
                (EXCLUDED.model, EXCLUDED.res_id, now() at time zone 'UTC') """.format(modelCandFieldObj.id, 'field_candidate_increment_letter_data__' + display_name))
        # self.env['ir.model.data']._process_end('hr_xploria')
        self.env['ir.model.fields'].sudo()._add_manual_fields(self)
        res = super(increment_letter_components, self).create(vals)
        return res

    def unlink(self):
        cr = self.env.cr
        if self:
            for data in self:
                existing_display_name = 'x_' + data.name.lower().replace(" ", "_")
                col_exists = sql.column_exists(cr, 'employee_increment_letter_data', existing_display_name)
                col_exists_in_candidate = sql.column_exists(cr, 'candidate_increment_letter_data', existing_display_name)
                if not col_exists:
                    existing_display_name = 'x_' + data.company_id.alias_name.lower() + '_' + data.name.lower().replace(" ", "_")
                    col_exists = sql.column_exists(cr, 'employee_increment_letter_data', existing_display_name)
                if not col_exists_in_candidate:
                    existing_display_name = 'x_' + data.company_id.alias_name.lower() + '_' + data.name.lower().replace(" ", "_")
                    col_exists_in_candidate = sql.column_exists(cr, 'candidate_increment_letter_data', existing_display_name)
                modelObj = self.env['ir.model'].sudo().search([('model', '=', 'employee.increment.letter.data')], limit=1)
                modelCandObj = self.env['ir.model'].sudo().search([('model', '=', 'candidate.increment.letter.data')], limit=1)
                if col_exists:
                    existingFieldsObj = self.env['ir.model.fields'].sudo().search([('name', '=', existing_display_name,), ('complete_name', '=', existing_display_name), ('model', '=', 'employee.increment.letter.data'), ('model_id', '=', modelObj.id), ('ttype', '=', 'float'), ('copied', '=', False),  # ('state', '=','manual')
                                                                                   ])
                    existingFieldsObj.unlink()
                if col_exists_in_candidate:
                    existingCandFieldsObj = self.env['ir.model.fields'].sudo().search([('name', '=', existing_display_name,), ('complete_name', '=', existing_display_name), ('model', '=', 'candidate.increment.letter.data'), ('model_id', '=', modelCandObj.id), ('ttype', '=', 'float'), ('copied', '=', False),  # ('state', '=','manual')
                                                                                       ])
                    existingCandFieldsObj.unlink()
        # self.env['ir.model.data'].sudo()._process_end('hr_xploria')
        self.env['ir.model.fields'].sudo()._add_manual_fields(self)
        res = super(increment_letter_components, self).unlink()
        return res

    def write(self, vals):
        cr = self.env.cr
        context = dict(self.env.context)
        uid = self.env.user.id
        record_id = self.id
        if isinstance(record_id, (int, float, complex)):
            self_obj = self.browse(record_id)
        elif isinstance(record_id, (tuple, list, dict, set)):
            self_obj = self.browse(record_id[0])
        if 'name' in vals and vals['name']:
            display_name = 'x_' + self_obj.company_id.alias_name.lower() + '_' + vals['name'].lower().replace(" ", "_")
            existing_display_name = 'x_' + self_obj.name.lower().replace(" ", "_")
            col_exists = sql.column_exists(cr, 'employee_increment_letter_data', existing_display_name)
            col_exists_in_candidate = sql.column_exists(cr, 'candidate_increment_letter_data', existing_display_name)
            if not col_exists:
                existing_display_name = 'x_' + self_obj.company_id.alias_name.lower() + '_' + self_obj.name.lower().replace(" ", "_")
                col_exists = sql.column_exists(cr, 'employee_increment_letter_data', existing_display_name)
            if not col_exists_in_candidate:
                existing_display_name = 'x_' + self_obj.company_id.alias_name.lower() + '_' + self_obj.name.lower().replace(" ", "_")
                col_exists_in_candidate = sql.column_exists(cr, 'candidate_increment_letter_data', existing_display_name)
            modelObj = self.env['ir.model'].sudo().search([('model', '=', 'employee.increment.letter.data')], limit=1)
            modelCandObj = self.env['ir.model'].sudo().search([('model', '=', 'candidate.increment.letter.data')], limit=1)
            if col_exists:
                try:
                    sql.rename_column(cr, 'employee_increment_letter_data', existing_display_name, display_name)
                except:
                    logging.info("Column already exists")
                existingFieldsObj = self.env['ir.model.fields'].sudo().search([('name', '=', existing_display_name), ('complete_name', '=', existing_display_name), ('model', '=', 'employee.increment.letter.data'), ('model_id', '=', modelObj.id), ('ttype', '=', 'float'), ('copied', '=', False),  # ('state', '=','manual')
                                                                               ])
                existingFieldsObj.sudo().unlink()
            modelFieldObj = self.env['ir.model.fields'].sudo().create({'name': display_name, 'complete_name': display_name, 'model': 'employee.increment.letter.data', 'model_id': modelObj.id, 'ttype': 'float', 'copied': False, 'state': 'manual', })
            cr.execute("""INSERT INTO ir_model_data (module, name, model, res_id, noupdate)
            VALUES ('hr_xploria', '{1}', 'ir.model.fields', {0}, false)
            ON CONFLICT (module, name)
            DO UPDATE SET (model, res_id, write_date) =
            (EXCLUDED.model, EXCLUDED.res_id, now() at time zone 'UTC') """.format(modelFieldObj.id, 'field_employee_increment_letter_data__' + display_name))

            if col_exists_in_candidate:
                try:
                    sql.rename_column(cr, 'candidate_increment_letter_data', existing_display_name, display_name)
                except:
                    logging.info("Column already exists in components")
                existingCandFieldsObj = self.env['ir.model.fields'].sudo().search([('name', '=', existing_display_name), ('complete_name', '=', existing_display_name), ('model', '=', 'candidate.increment.letter.data'), ('model_id', '=', modelCandObj.id), ('ttype', '=', 'float'), ('copied', '=', False),  # ('state', '=','manual')
                                                                                   ])
                existingCandFieldsObj.sudo().unlink()
            modelCandFieldObj = self.env['ir.model.fields'].sudo().create({'name': display_name, 'complete_name': display_name, 'model': 'candidate.increment.letter.data', 'model_id': modelCandObj.id, 'ttype': 'float', 'copied': False, 'state': 'manual', })
            cr.execute("""INSERT INTO ir_model_data (module, name, model, res_id, noupdate)
            VALUES ('hr_xploria', '{1}', 'ir.model.fields', {0}, false)
            ON CONFLICT (module, name)
            DO UPDATE SET (model, res_id, write_date) =
            (EXCLUDED.model, EXCLUDED.res_id, now() at time zone 'UTC') """.format(modelFieldObj.id, 'field_candidate_increment_letter_data__' + display_name))

        self.env['ir.model.fields'].sudo()._add_manual_fields(self)
        # self.env['ir.model.data'].sudo()._process_end('hr_xploria')
        res = super(increment_letter_components, self).write(vals)
        return res


class document_type(models.Model):
    _name = 'document.type'
    _description = "Document Type"
    _order = "sequence asc"

    name = fields.Char("Name", required=True)
    short_name = fields.Char("Short Name", required=True)
    description = fields.Text("Description")
    active = fields.Boolean("Active", default=True)
    sequence = fields.Integer("Sequence", default=0)
    is_candidate = fields.Boolean("Show for candidate", default=True)
    is_employee = fields.Boolean("Show for employee", default=True)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    is_template = fields.Boolean("Use it as template", default=False)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(document_type, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class company_important_contacts(models.Model):
    _name = 'company.important.contacts'
    _description = "Company Important Contacts"

    name = fields.Char("Name", required=True)
    # mobile = fields.Char("Mobile Number")
    # email = fields.Char('Email')
    document_file = fields.Binary(string='Document File', required=True)
    document_file_name = fields.Char(string='Document File Name')
    active = fields.Boolean("Active", default=True)
    sequence = fields.Integer("Sequence", default=0)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    is_template = fields.Boolean("Use it as template", default=False)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(company_important_contacts, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            for res in result:
                if 'document_file' in res and res['document_file']:
                    res['document_file'] = res['document_file'].decode()
                if 'id' in res and res['id']:
                    ir_attachment_obj = self.env['ir.attachment'].sudo().search_read([('res_model', '=', 'company.important.contacts'), ('res_id', '=', int(res['id'])), ('res_field', '=', 'document_file')], ['file_size'])
                    res['document_file_size'] = ir_attachment_obj[0]['file_size'] if ir_attachment_obj and ir_attachment_obj[0] else ''
            return result

    @api.model
    def download_important_contact_document(self, record_id):
        cr = self.env.cr
        uid = self.env.user.id
        filename = self.env['company.important.contacts'].search([('id', '=', int(record_id))])
        filecontent = self.env['ir.attachment'].search_read([('res_model', '=', 'company.important.contacts'), ('res_id', '=', int(record_id)), ('res_field', '=', 'document_file')], ['raw'])
        if filename and filecontent and len(filecontent):
            filecontent = base64.b64encode(filecontent[0]['raw']).decode()
            return {'filecontent': filecontent, 'filename': filename.document_file_name}
        return {'filecontent': False}

    @api.model
    def get_document_file_data(self, data):
        cr = self.env.cr
        uid = self.env.user.id
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'company.important.contacts'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', data['doc_name'])], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}


class company_documents(models.Model):
    _name = 'company.documents'
    _description = "Company Documents"

    name = fields.Char("Name", required=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict')
    document_file = fields.Binary(string='Document File', required=True)
    document_file_name = fields.Char(string='Document File Name')
    active = fields.Boolean("Active", default=True)
    sequence = fields.Integer("Sequence", default=0)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    is_template = fields.Boolean("Use it as template", default=False)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(company_documents, self).read(fields=fields, load=load)
        for res in result:
            if 'document_file' in res and res['document_file']:
                res['document_file'] = res['document_file'].decode()
            if 'id' in res and res['id']:
                ir_attachment_obj = self.env['ir.attachment'].sudo().search_read([('res_model', '=', 'company.documents'), ('res_id', '=', int(res['id'])), ('res_field', '=', 'document_file')], ['file_size'])
                res['document_file_size'] = ir_attachment_obj[0]['file_size'] if ir_attachment_obj and ir_attachment_obj[0] else ''
        return result

    @api.model
    def get_document_file_data(self, data):
        cr = self.env.cr
        uid = self.env.user.id
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'company.documents'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', data['doc_name'])], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}


class quotes_details(models.Model):
    _name = 'quotes.details'
    _description = "Quotes Details"
    _rec_name = "author"

    name = fields.Char("Quote", required=True)
    author = fields.Char("Quote Author")
    quoted_text = fields.Html("Quoted Text")
    is_active = fields.Boolean("Active", default=True)
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    is_template = fields.Boolean("Use it as template", default=False)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(quotes_details, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class res_country_inherited(models.Model):
    _inherit = 'res.country'

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(res_country_inherited, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class res_partner_inherited(models.Model):
    _inherit = 'res.partner'

    ifsc_code = fields.Char("IFSC Code")
    bank_name = fields.Char("Bank Name", index=True)
    branch_name = fields.Char("Bank Branch Name")
    branch_address = fields.Char("Bank Branch Address")
    branch_state = fields.Many2one("res.country.state", "Branch State", ondelete='restrict', index=True)
    branch_country = fields.Many2one("res.country", "Branch Country", ondelete='restrict', index=True)
    branch_city = fields.Char("Bank Branch City")
    branch_zipcode = fields.Char("Bank Branch Zipcode")
    bank_account_number = fields.Char("Bank Account Number")
    name_as_per_bank_records = fields.Char("Name of Account Holder as per Bank Records")
    internal_notes = fields.Char("Internal Notes")
    gst_number = fields.Char("GST Number")

    @api.model
    def get_partner_details(self, data):
        result = {}
        cr = request.env.cr

        orderby = ""
        query_condition = ""

        query = """select rp.name, COALESCE(rc.name, '') as company_name, rp.email, COALESCE(rp.phone,'') as phone,rp.id 
                    from res_partner as rp left join res_company as rc on rc.id = rp.company_id
                    where  rp.active= true """
        if 'search' in data and data['search'] != '':
            query_condition = ''' and (rp.name::text ilike '%{0}%'
                                    OR company_name::text ilike '%{0}%'
                                    OR rp.website::text ilike '%{0}%'
                                    OR rp.email::text ilike '%{0}%'
                                    OR rp.phone::text ilike '%{0}%'
                                    )'''.format(data['search'])
        if 'order' in data and data['order'] != '':
            orderby = ' order by ' + data['order']

        query = query + query_condition + orderby

        cr.execute(query)
        vals = cr.fetchall()
        result['length'] = len(vals)
        result['data'] = vals[data['start']:min(data['start'] + data['length'], result['length'])]
        return result

    @api.model
    def get_partner_form_data(self, partner_id):
        # logging.info("daaaaata : ....")
        # logging.info(partner_id)
        # logging.info(str(type(partner_id)))
        if isinstance(partner_id, int):
            rec = self.env['res.partner'].sudo().search_read([('id', '=', partner_id)],
                                                             ['name', 'email', 'phone', 'website', 'street', 'street2',
                                                              'city', 'state_id', 'country_id', 'zip', 'ifsc_code',
                                                              'bank_name', 'branch_name', 'branch_address',
                                                              'branch_state', 'branch_country', 'branch_city',
                                                              'branch_zipcode', 'bank_account_number',
                                                              'name_as_per_bank_records', 'internal_notes','gst_number','is_company'])
            return {'data': rec[0]}
        else:
            return {
                'data': {'name': '', 'email': '', 'phone': '', 'website': '', 'street': '', 'street2': '', 'city': '',
                         'state_id': '', 'country_id': '', 'zip': '', 'ifsc_code': '', 'bank_name': '',
                         'branch_name': '', 'branch_address': '', 'branch_state': '', 'branch_country': '',
                         'branch_city': '', 'branch_zipcode': '', 'bank_account_number': '',
                         'name_as_per_bank_records': '', 'internal_notes': '','gst_number':'','is_company':False}}

    @api.model
    def save_partner_data(self, id, data):
        if id and isinstance(id, int):
            partnerObj = self.env['res.partner'].browse(id)
            partnerObj.write(data)
        else:
            self.create(data)
        return True

class office_location(models.Model):
    _name = "office.location"
    _description = 'Office Location'
    _rec_name = 'name'

    name = fields.Char('Office Location', size=255, required=True)
    is_active = fields.Boolean('Active', default=True)
    company_id = fields.Many2one('res.company', string='Company', default=lambda self: self.env.company)
    # street = fields.Char("Street", required=True)
    # street2 = fields.Char("Street 2", required=True)
    # landmark = fields.Char("Landmark")
    # city = fields.Char("City", required=True)
    # state_id = fields.Many2one("res.country.state", "State", ondelete='restrict', required=True)
    # country_id = fields.Many2one("res.country", "Country", ondelete='restrict', required=True)
    # zip = fields.Char("Zipcode", required=True)

    @api.model
    def create_dpd_data(self, data):
        officeLocationObj = self.env['office.location'].search([('name', '=ilike', data['text'])], limit=1)
        if officeLocationObj:
            return {'id': officeLocationObj.name, 'text': officeLocationObj.name}
        else:
            officeLocationObj = self.env['office.location'].create({'name': data['text'].title()})
            return {'id': officeLocationObj.name, 'text': officeLocationObj.name}


# Employee Attendance Changes
class employee_work_mode(models.Model):
    _name = 'employee.work.mode'
    _description = "Employee Work Modes"

    name = fields.Char("Employee Work Mode", required=True)
    exclude_from_biometric = fields.Boolean("Is Biometrics Excluded", default=False)
    description = fields.Text("Description")
    active = fields.Boolean("Active", default=True)
    sequence = fields.Integer("Sequence", default=0)


class employee_biometric_mapper(models.Model):
    _name = 'employee.biometric.mapper'
    _description = "Employee Work Modes"
    _rec_name = "employee_id"

    employee_code = fields.Char(string='Biometric Code', required=True)
    employee_id = fields.Many2one('employee.profile', string='Employee', ondelete='cascade')
    candidate_id = fields.Many2one('candidate.profile', string='Candidate', ondelete='set null')
    workmode_id = fields.Many2one('employee.work.mode', string='Work Mode',required=True, ondelete='cascade')
    active = fields.Boolean("Active", default=True)

    _sql_constraints = [
        ('employee_biometric_uniq', 'unique (employee_id)', "The Employee ID is already mapped with Biometric Code."),
        ('candidate_biometric_uniq', 'unique (candidate_id)', "The Candidate ID is already mapped with Biometric Code."),
    ]

class res_company_api_configuration_details(models.Model):
    _name = 'res.company.api.configuration.details'
    _description = "Company API Configuration Details"
    _order = 'create_date desc'
    _rec_name = "name"

    company_id = fields.Many2one('res.company', "Company", required=True)
    api_type = fields.Selection(API_TYPE, "API Type")
    endpoint_url = fields.Char('Endpoint URL')
    username = fields.Char('Username')
    password = fields.Char('Password')
    token = fields.Char('Token')
    active = fields.Boolean('Active', default=True)
    name = fields.Char('Name')

    @api.model
    def create(self, vals):
        if 'username' in vals and vals['username'] and 'password' in vals and vals['password'] and 'endpoint_url' in vals and vals['endpoint_url']:
            vals['token'] = self.generate_auth_token(vals)
        else:
            vals['token'] = ""
        res = super(res_company_api_configuration_details, self).create(vals)
        return res

    def write(self, vals):
        if 'username' in vals and vals['username'] and 'password' in vals and vals['password'] and 'endpoint_url' in vals and vals['endpoint_url']:
            vals['token'] = self.generate_auth_token(vals)
        return super(res_company_api_configuration_details, self).write(vals)

    def generate_auth_token(self, data=None):
        if data:
            headers = {
                "Content-Type": "application/json"
            }
            request_data = {
                "username": data['username'],
                "password": data['password'],
            }
            try:
                response = requests.post(data['endpoint_url'] + 'api-token-auth/', headers=headers, data=json.dumps(request_data))
                response.raise_for_status()

                if response.status_code == 200:
                    auth_token = response.json()
                    return auth_token['token']
                elif response.status_code == 201:
                    logging.info("Resource created successfully.")
                else:
                    logging.info("Unhandled status code:", response.status_code)
            except requests.exceptions.HTTPError as http_err:
                # Handle HTTP error
                if response.status_code == 401:
                    logging.info("Unauthorized: Invalid username or password.")
                elif response.status_code == 403:
                    logging.info("Forbidden: You do not have permission to access this resource.")
                elif response.status_code == 500:
                    logging.info("Server error: Please try again later.")
                else:
                    logging.info(f"HTTP error occurred: {http_err}")
            except requests.exceptions.RequestException as req_err:
                logging.info(f"Request error occurred: {req_err}")
        return ""


class res_company_employee_attendance_header(models.Model):
    _name = 'res.company.employee.attendance.header'
    _description = 'Company Attendance Header'
    _rec_name = 'name'

    name = fields.Char(string='Name', required=True)
    company_id = fields.Many2one('res.company', string='Company', required=True)
    api_response = fields.Text('API Response')
    start_datetime = fields.Datetime('Start Datetime')
    end_datetime = fields.Datetime('End Datetime')
    description = fields.Text(string='Description')
    active = fields.Boolean(string='Active', default=True)
    company_attendance_details_ids = fields.One2many("res.company.employee.attendance.details", "company_attendance_header_id", string="Company Attendance Details", required=True)

    @api.model
    def process_attendance_details(self, api_data=None):
        companyAttendanceDetailsModel = self.env['res.company.employee.attendance.details']
        if api_data and 'data' in api_data and api_data['data']:
            transactions = api_data['data']['data'] if 'data' in api_data['data'] and api_data['data']['data'] else []
            for transaction in transactions:
                attendanceDetailsDict = {'company_attendance_header_id': api_data['attendance_header_id']}
                if 'punch_time' in transaction and transaction['punch_time']:
                    attendanceDetailsDict.update({'punch_time': datetime.datetime.strptime(transaction['punch_time'], "%Y-%m-%d %H:%M:%S")})  # .strftime("%d/%m/%Y %H:%M:%S"),})
                if 'emp_code' in transaction and transaction['emp_code']:
                    biometricMapperObj = self.env['employee.biometric.mapper'].search([('employee_code','=',str(transaction['emp_code']))])
                    if biometricMapperObj:
                        if biometricMapperObj.employee_id:
                            attendanceDetailsDict.update({'employee_id':int(biometricMapperObj.employee_id)})
                        if biometricMapperObj.candidate_id:
                            attendanceDetailsDict.update({'candidate_id':int(biometricMapperObj.candidate_id)})
                        attendanceDetailsDict.update({'employee_code' :int(transaction['emp_code']) })
                    else:
                        continue
                if 'punch_state' in transaction and transaction['punch_state']:
                    attendanceDetailsDict.update({'punch_state': transaction['punch_state']})
                if 'emp_code' in transaction and transaction['emp_code'] and 'punch_time' in transaction and transaction['punch_time']:
                    companyAttendanceDetailsObj = companyAttendanceDetailsModel.search([('punch_time', '=', datetime.datetime.strptime(transaction['punch_time'], "%Y-%m-%d %H:%M:%S")),
                                                                                        ('employee_code', '=', int(transaction['emp_code']))])
                    if companyAttendanceDetailsObj:
                        companyAttendanceDetailsObj.write(attendanceDetailsDict)
                        continue
                companyAttendanceDetailsModel.create(attendanceDetailsDict)
            return True
        else:
            raise ValidationError(_('Missing API Response Details...'))

    @api.model
    def fetch_attendance_details(self):
        apiConfigModel = self.env['res.company.api.configuration.details']
        companyAttendanceHeaderModel = self.env['res.company.employee.attendance.header']
        current_date = datetime.datetime.utcnow().date()  # '2025-02-25'# #'2025-01-10'
        apiConfigObjs = apiConfigModel.search_read([('name', '=', 'Biometric')], ['endpoint_url', 'token', 'username', 'password'])
        if apiConfigObjs:
            apiConfigObj = apiConfigObjs[0]
            if 'token' in apiConfigObj and apiConfigObj['token'] and 'endpoint_url' in apiConfigObj and apiConfigObj['endpoint_url']:
                headers = {
                    "Content-Type": "application/json",
                    "Authorization": "Token " + apiConfigObj['token']
                }
                start_datetime = f"{current_date} 00:00:00",
                end_datetime = f"{current_date} 23:59:59",
                transaction_url = apiConfigObj['endpoint_url'] + "iclock/api/transactions/?start_time=" + start_datetime[0] + "&end_time=" + end_datetime[0] + "&page_size=200"
                try:
                    response = requests.get(transaction_url, headers=headers)
                    response.raise_for_status()

                    if response.status_code == 200 or response.status_code == 201:
                        transaction_details = response.json()
                        if transaction_details:
                            attendanceHeaderDict = {
                                'name': start_datetime[0] + '-' + end_datetime[0],
                                'company_id': self.env.user.company_id.id,
                                'start_datetime': datetime.datetime.strptime(start_datetime[0], "%Y-%m-%d %H:%M:%S"),  # .strftime("%d/%m/%Y %H:%M:%S"),
                                'end_datetime': datetime.datetime.strptime(end_datetime[0], "%Y-%m-%d %H:%M:%S"),  # .strftime("%d/%m/%Y %H:%M:%S"),
                                'api_response': transaction_details,
                            }
                            attendanceHeaderObj = companyAttendanceHeaderModel.search([('name', 'ilike', '%{0}%'.format(start_datetime[0] + '-' + end_datetime[0])),
                                                                                       ('company_id', '=', self.env.user.company_id.id)])
                            if attendanceHeaderObj:
                                record_id = attendanceHeaderObj.id
                            else:
                                record_id = companyAttendanceHeaderModel.create(attendanceHeaderDict).id
                            transaction_data = {'data': transaction_details, 'attendance_header_id': record_id}
                            return self.process_attendance_details(transaction_data)
                    else:
                        logging.info("Unhandled status code:", response.status_code)
                except requests.exceptions.HTTPError as http_err:
                    # Handle HTTP error
                    if response.status_code == 401:
                        logging.info("Unauthorized: Invalid username or password.")
                        auth_data = {
                            'username': apiConfigObj['username'] if 'username' in apiConfigObj and apiConfigObj['username'] else None,
                            'password': apiConfigObj['password'] if 'password' in apiConfigObj and apiConfigObj['password'] else None,
                        }
                        new_auth_token = apiConfigModel.generate_auth_token(auth_data)
                        apiConfigModel.browse(apiConfigObj['id']).write({'token': new_auth_token})
                    elif response.status_code == 403:
                        logging.info("Forbidden: You do not have permission to access this resource.")
                    elif response.status_code == 500:
                        logging.info("Server error: Please try again later.")
                    else:
                        logging.info(f"HTTP error occurred: {http_err}")
                except requests.exceptions.RequestException as req_err:
                    logging.info(f"Request error occurred: {req_err}")
            else:
                raise ValidationError(_('Auth Token and EndPoint URL is not available.'))
        else:
            raise ValidationError(_('"Biometric" API Configuration is not available'))
        return False


class res_company_employee_attendance_details(models.Model):
    _name = 'res.company.employee.attendance.details'
    _description = 'Company Employee Attendance Details'

    company_attendance_header_id = fields.Many2one('res.company.employee.attendance.header', string='Attendance Header', required=True, ondelete='cascade')
    employee_id = fields.Many2one('employee.profile', string='Employee', ondelete='cascade')
    candidate_id = fields.Many2one('candidate.profile', string='Candidate', ondelete='set null')
    punch_time = fields.Datetime(string='Punch Time', required=True)
    punch_state = fields.Selection(PUNCH_STATE, string='Punch State', required=True)
    employee_code = fields.Integer(string='Biometric Code')

    def get_date_series(self,from_date,to_date):
        cr = self.env.cr
        query = """
            SELECT STRING_AGG(format('"%s" TEXT',to_char(d::DATE, 'DD, FMMonth YYYY (FMDay)')),', ')
            FROM generate_series('{0}'::DATE, '{1}'::DATE, INTERVAL '1 day') d;
        """.format(from_date, to_date)
        cr.execute(query)
        date_series = cr.fetchone()
        if date_series:
            return date_series[0]

    @api.model
    def get_employee_attendance_data(self, data=None):
        queryCondition = " WHERE TRUE "
        from_date = ""
        to_date = ""
        if 'search' in data:
            search_dict = data['search']
            if re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) >= 1:
                filter_dict = literal_eval(search_dict)
                if 'employee_id' in filter_dict and filter_dict['employee_id']:
                    #queryCondition += " AND ac.employee_id = {0}".format(filter_dict['employee_id'])
                    queryCondition += " AND ac.person_id = {0}".format(filter_dict['employee_id'])
                if 'workmode_id' in filter_dict and filter_dict['workmode_id']:
                    queryCondition += " AND emr.workmode_id = {0}".format(filter_dict['workmode_id'])
                if 'from_date' in filter_dict and filter_dict['from_date'] and filter_dict and 'to_date' in filter_dict and filter_dict['to_date']:
                    from_date = filter_dict['from_date']  # '2025-03-03' #
                    to_date = filter_dict['to_date']  # '2025-03-10' #
        query = """
            WITH attendance_crosstab AS (
                SELECT *
                FROM crosstab(
                  $ct$
                    SELECT
                        COALESCE(emp.id, cand.id)::int AS person_id,
                        CASE 
                            WHEN emp.id IS NOT NULL THEN CONCAT_WS(' ', emp.first_name, emp.middle_name, emp.last_name) || ' (' || emp.employee_internal_id || ')'
                            ELSE CONCAT_WS(' ', cand.first_name, cand.middle_name, cand.last_name) || ' (' || cand.candidate_internal_id || ')'
                        END AS person_name,
                        TO_CHAR(d.punch_date, 'DD-Month') AS punch_day,
                        TO_CHAR(MIN(a.punch_time), 'HH24:MI') || ' / ' || TO_CHAR(MAX(a.punch_time), 'HH24:MI') 
                                  || ' / ' || TO_CHAR(MAX(a.punch_time) - MIN(a.punch_time), 'HH24:MI')
                    FROM generate_series('{0}'::date, '{1}'::date, interval '1 day') d(punch_date)
                    LEFT JOIN employee_biometric_mapper bm ON bm.active = TRUE
                    LEFT JOIN employee_profile emp ON bm.employee_id = emp.id
                    LEFT JOIN candidate_profile cand ON bm.candidate_id = cand.id
                    LEFT JOIN res_company_employee_attendance_details a
                        ON a.employee_code = bm.employee_code::int AND a.punch_time::date = d.punch_date
                    WHERE emp.id IS NOT NULL OR cand.id IS NOT NULL
                    GROUP BY d.punch_date, emp.id, emp.first_name, emp.middle_name, emp.last_name, emp.employee_internal_id,
                             cand.id, cand.first_name, cand.middle_name, cand.last_name
                    ORDER BY person_id, d.punch_date
                  $ct$,
                  $ct$
                    SELECT TO_CHAR(d, 'DD-Month') 
                    FROM generate_series('{0}'::date, '{1}'::date, interval '1 day') d
                  $ct$
                ) AS ct (
                  person_id INT,
                  person_name TEXT,
                  {2}
                )
            )
            SELECT ac.*
            FROM attendance_crosstab ac
            LEFT JOIN employee_biometric_mapper emr ON emr.employee_id = ac.person_id
        """.format(from_date,to_date,self.get_date_series(from_date,to_date))

        if data['length'] == -1:
            queryOrder = ''' ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        attendance_results = self.execute_tree_view('', '', query, queryCondition, queryOrder, '')
        if attendance_results and 'data' in attendance_results and attendance_results['data']:
            date_keys = [key for key in attendance_results['data'][0].keys() if key not in ('person_id', 'person_name')]
        else:
            date_keys = []
        return {
            'attendance_results': attendance_results,
            'date_headers': date_keys
        }

    @api.model
    def get_employee_attendance_data_old(self, data=None):
        query = ""
        queryCondition = ""
        groupBy = ""
        if not data:
            data = dict()
        base_query = """
            SELECT ep.id, employee_internal_id, CONCAT_WS(' ',first_name, middle_name, last_name) as employee_name,
            to_char(MIN(rcad.punch_time),'DD/MM/YYYY hh:mm:ss') as start_time, 
            to_char(MAX(rcad.punch_time),'DD/MM/YYYY hh:mm:ss') as end_time,
            TRUNC(EXTRACT(EPOCH FROM MAX(rcad.punch_time) - MIN(rcad.punch_time)) / 3600::NUMERIC,2) AS total_hours,
        """
        query += ' %(where)s'
        search_data = self.env['employee.profile']._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(search_data, int) and not isinstance(search_data, list):
            from_clause, where_clause, where_clause_params = search_data.get_sql()
            where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause, 'ep')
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
                filter_dict = literal_eval(search_dict)
                if 'global_search_value' in filter_dict and filter_dict['global_search_value']:
                    queryCondition += ''' AND (CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name)::text ilike '{0}'
                                    OR CONCAT_WS(' ', ep.first_name, ep.last_name)::text ilike '{0}'
                                    OR to_char(rcad.punch_time,'DD/MM/YYYY')::text ilike '{0}'
                                    OR ep.employee_internal_id::text ilike '{0}' )
                          '''.format('%' + filter_dict['global_search_value'] + '%')
                if 'employee_id' in filter_dict and filter_dict['employee_id']:
                    queryCondition += " AND ep.id = {0}".format(filter_dict['employee_id'])
                if 'from_date' in filter_dict and filter_dict['from_date'] and filter_dict and 'to_date' in filter_dict and filter_dict['to_date']:
                    queryCondition += " AND rcad.punch_time::date >= '{0}' AND rcad.punch_time::date <= '{1}' ".format(filter_dict['from_date'], filter_dict['to_date'])
                if 'view_type' in filter_dict and filter_dict['view_type']:
                    if filter_dict['view_type'] == 'Day':
                        base_query += ''' TO_CHAR(rcad.punch_time::date, 'DD/MM/YYYY') AS day_date '''
                        groupBy += ''' GROUP by  day_date,ep.id '''
                        data['order'] = ' day_date,employee_name '
                    if filter_dict['view_type'] == 'Week':
                        base_query += ''' CONCAT('WEEK - ',COALESCE(EXTRACT(WEEK FROM rcad.punch_time),EXTRACT(WEEK FROM rcah.write_date))) AS week_number '''
                        groupBy += ''' GROUP by  week_number,ep.id '''
                        data['order'] = ' week_number,employee_name '
                    if filter_dict['view_type'] == 'Month':
                        base_query += ''' TO_CHAR(COALESCE(rcad.punch_time,rcah.write_date), 'Month') AS month_name '''
                        groupBy += ''' GROUP by  month_name,ep.id '''
                        data['order'] = ' month_name,employee_name '
        else:
            queryCondition += " AND rcad.punch_time = CURRENT_DATE "
        base_query += """
            FROM employee_profile ep
            INNER JOIN res_company_employee_attendance_header as rcah ON ep.company_id = rcah.company_id
            LEFT JOIN res_company_employee_attendance_details as rcad ON rcah.id = rcad.company_attendance_header_id 
            AND ep.id = rcad.employee_id
            WHERE 1=1
        """
        if groupBy:
            queryCondition += groupBy
        else:
            queryCondition += " GROUP By ep.id,rcah.id,week_number,month_name "
        if data['length'] == -1:
            queryOrder = ''' ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        data = self.execute_tree_view('', base_query, query, queryCondition, queryOrder, '')
        return data

    @api.model
    def execute_tree_view(self, prequery, base_query, query, queryCondition, queryOrder, postquery):
        """
        """
        cr = self.env.cr
        # result = {}
        cr.execute('''select count(*) from (''' + base_query + query + queryCondition + ''') main''')
        count = cr.fetchone()
        cr.execute(prequery + base_query + query + queryCondition + queryOrder + postquery)
        data = cr.dictfetchall()
        result = {'count': count and count[0],
                  'data': data}
        return result






class hr_industry(models.Model):
    _name = 'hr.industry'
    _description = 'Industries'

    name = fields.Char(string='Industry Name', required=True)
    is_active = fields.Boolean(string='Active', default=True)
